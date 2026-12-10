from decimal import Decimal

from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import JSONParser
from .models import RoomBooking, Invoice, PAYMENT_STATUS
from .serializers import RoomBookingSerializer, InvoiceSerializer
from .services.room_status import sync_room_status
from ..api.authentication import SupabaseAuthentication
from ..api.permissions import IsManager
from ..api.audit import record_audit, diff_changes
from django.utils import timezone


class AdminListPagination(PageNumberPagination):
    # Admin lists are small (dozens of bookings, 29 rooms): fetch in ONE
    # request instead of following 20-per-page links sequentially — that
    # waterfall against a sleeping free-tier backend is what made admin
    # pages feel like they took forever.
    page_size = 100
    page_size_query_param = 'page_size'
    max_page_size = 200


class AdminBookingViewSet(viewsets.ModelViewSet):
    """
    Admin endpoints for booking management.
    Requires Supabase authentication.
    Only managers can view and manage all bookings.
    """
    queryset = RoomBooking.objects.all().order_by('-created_at')
    serializer_class = RoomBookingSerializer
    authentication_classes = [SupabaseAuthentication]
    permission_classes = [IsAuthenticated, IsManager]
    parser_classes = (JSONParser,)
    pagination_class = AdminListPagination

    # Audit every literal booking edit / delete through the viewset.
    def update(self, request, *args, **kwargs):
        booking = self.get_object()
        before = {f: getattr(booking, f, None) for f in (
            'status', 'payment_status', 'amount_paid', 'total_price',
            'check_in', 'check_out', 'guest_name', 'guest_email', 'guest_phone',
        )}
        response = super().update(request, *args, **kwargs)
        if response.status_code == 200:
            # The serializer's update() returns a fresh instance; reload so
            # the diff reads the actually-saved values.
            booking.refresh_from_db()
            changes = diff_changes(booking, list(before), before=before)
            if changes:
                record_audit(
                    request.user, category='booking', action='updated',
                    event='booking.updated',
                    summary=(f'updated booking {booking.reference} '
                             f'for {booking.guest_name}'),
                    object_type='RoomBooking', object_id=booking.id,
                    changes=changes,
                )
                sync_room_status(booking.room)
        return response

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        booking = self.get_object()
        room = booking.room
        record_audit(
            request.user, category='booking', action='deleted',
            event='booking.deleted',
            summary=(f'deleted booking {booking.reference} '
                     f'for {booking.guest_name} (Room {room.room_number})'),
            object_type='RoomBooking', object_id=booking.id,
        )
        response = super().destroy(request, *args, **kwargs)
        sync_room_status(room)
        return response

    def get_queryset(self):
        """Return all bookings for admin view.

        The serializer nests the full room object, so select_related avoids an
        N+1 (one extra query per booking) that made the admin list crawl.
        """
        return RoomBooking.objects.select_related('room').order_by('-created_at')
    
    @action(detail=True, methods=['patch'])
    def confirm_booking(self, request, pk=None):
        """
        Confirm a booking and mark room as unavailable.
        Called when manager confirms the order.
        """
        try:
            booking = self.get_object()
            
            if booking.status == 'CONFIRMED':
                return Response(
                    {'error': 'Booking already confirmed'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # Mark booking as confirmed. We deliberately do NOT flip the room's
            # global status here: availability is date-based, and setting the
            # room to RESERVED would hide it from every future date.
            old_status = booking.status
            booking.status = 'CONFIRMED'
            booking.save()
            record_audit(
                request.user, category='booking', action='updated',
                event='booking.status_changed',
                summary=(f'confirmed booking {booking.reference} '
                         f'for {booking.guest_name} (Room {booking.room.room_number})'),
                object_type='RoomBooking', object_id=booking.id,
                changes={'status': {'old': old_status, 'new': 'CONFIRMED'}},
            )

            room_status = sync_room_status(booking.room)

            return Response({
                'booking': RoomBookingSerializer(booking).data,
                'message': 'Booking confirmed',
                'room_status': room_status
            }, status=status.HTTP_200_OK)

        except RoomBooking.DoesNotExist:
            return Response(
                {'error': 'Booking not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=True, methods=['patch'])
    def check_in_guest(self, request, pk=None):
        """Check a confirmed guest in (CONFIRMED -> CHECKED_IN)."""
        try:
            booking = self.get_object()

            if booking.status != 'CONFIRMED':
                return Response(
                    {'error': f'Cannot check in from status: {booking.status}'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            old_status = booking.status
            booking.status = 'CHECKED_IN'
            booking.save()
            record_audit(
                request.user, category='booking', action='updated',
                event='booking.checked_in',
                summary=(f'checked in {booking.guest_name} '
                         f'(Room {booking.room.room_number}, {booking.reference})'),
                object_type='RoomBooking', object_id=booking.id,
                changes={'status': {'old': old_status, 'new': 'CHECKED_IN'}},
            )

            # Log the arrival for housekeeping, but never fail check-in if a
            # housekeeping row already exists.
            try:
                from .services.booking_service import BookingService
                BookingService.create_housekeeping(booking)
            except Exception:
                pass

            room_status = sync_room_status(booking.room)

            return Response({
                'booking': RoomBookingSerializer(booking).data,
                'message': 'Guest checked in',
                'room_status': room_status
            }, status=status.HTTP_200_OK)

        except RoomBooking.DoesNotExist:
            return Response(
                {'error': 'Booking not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=True, methods=['patch'])
    def mark_paid(self, request, pk=None):
        """Record a booking's payment state.

        Accepts ``payment_status`` (UNPAID / DEPOSIT_PAID / PAID / REFUNDED) or
        the legacy ``paid`` boolean. ``amount_paid`` defaults to the full total
        for PAID, half for DEPOSIT_PAID, and zero otherwise.
        """
        try:
            booking = self.get_object()
            total = booking.total_price

            new_status = request.data.get('payment_status')
            if not new_status:
                paid = request.data.get('paid', True)
                new_status = 'PAID' if paid else 'UNPAID'

            valid = {choice[0] for choice in PAYMENT_STATUS}
            if new_status not in valid:
                return Response(
                    {'error': f'Invalid payment_status. Use one of {sorted(valid)}.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            defaults = {
                'PAID': total,
                'DEPOSIT_PAID': (total / 2).quantize(Decimal('0.01')),
                'UNPAID': Decimal('0.00'),
                'REFUNDED': Decimal('0.00'),
            }
            amount_paid = request.data.get('amount_paid', defaults[new_status])
            try:
                amount_paid = Decimal(str(amount_paid))
            except Exception:
                return Response(
                    {'error': 'amount_paid must be a number.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            before_payment = {
                'payment_status': booking.payment_status,
                'amount_paid': booking.amount_paid,
            }
            booking.payment_status = new_status
            booking.amount_paid = amount_paid
            booking.save(update_fields=['payment_status', 'amount_paid'])
            record_audit(
                request.user, category='payment', action='updated',
                event='payment.marked_paid' if new_status == 'PAID' else 'payment.updated',
                summary=(f'marked booking {booking.reference} '
                         + (f'as paid ₦{amount_paid}' if new_status == 'PAID'
                            else f'payment set to {new_status} (₦{amount_paid})')
                         + f' ({booking.guest_name}, Room {booking.room.room_number})'),
                object_type='RoomBooking', object_id=booking.id,
                changes=diff_changes(
                    booking, ['payment_status', 'amount_paid'], before=before_payment),
            )

            return Response({
                'booking': RoomBookingSerializer(booking).data,
                'message': f'Payment status set to {new_status}.',
            }, status=status.HTTP_200_OK)

        except RoomBooking.DoesNotExist:
            return Response(
                {'error': 'Booking not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=True, methods=['patch'])
    def checkout_guest(self, request, pk=None):
        """
        Mark guest as checked out.
        Room becomes available again.
        """
        try:
            booking = self.get_object()
            
            if booking.status != 'CHECKED_IN':
                return Response(
                    {'error': f'Cannot checkout from status: {booking.status}'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # Mark booking as checked out (COMPLETED is not a valid booking
            # status; CHECKED_OUT is).
            old_status = booking.status
            booking.status = 'CHECKED_OUT'
            booking.save()
            record_audit(
                request.user, category='booking', action='updated',
                event='booking.checked_out',
                summary=(f'checked out {booking.guest_name} '
                         f'(Room {booking.room.room_number}, {booking.reference})'),
                object_type='RoomBooking', object_id=booking.id,
                changes={'status': {'old': old_status, 'new': 'CHECKED_OUT'}},
            )

            # Recompute the room's display status from its remaining bookings
            # rather than assuming AVAILABLE (the room may be booked again).
            room_status = sync_room_status(booking.room)

            return Response({
                'booking': RoomBookingSerializer(booking).data,
                'message': 'Guest checked out successfully',
                'room_status': room_status
            }, status=status.HTTP_200_OK)
        
        except RoomBooking.DoesNotExist:
            return Response(
                {'error': 'Booking not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )
    
    @action(detail=True, methods=['patch'])
    def cancel_booking(self, request, pk=None):
        """
        Cancel a booking.
        Room becomes available again if it was reserved.
        """
        try:
            booking = self.get_object()
            
            if booking.status in ['CHECKED_OUT', 'CANCELLED']:
                return Response(
                    {'error': f'Cannot cancel booking with status: {booking.status}'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # Mark booking as cancelled
            old_status = booking.status
            booking.status = 'CANCELLED'
            booking.save()
            record_audit(
                request.user, category='booking', action='updated',
                event='booking.cancelled',
                summary=(f'cancelled booking {booking.reference} '
                         f'for {booking.guest_name} (Room {booking.room.room_number})'),
                object_type='RoomBooking', object_id=booking.id,
                changes={'status': {'old': old_status, 'new': 'CANCELLED'}},
            )

            # Recompute the room's status from the bookings that remain.
            room_status = sync_room_status(booking.room)

            return Response({
                'booking': RoomBookingSerializer(booking).data,
                'message': 'Booking cancelled successfully',
                'room_status': room_status
            }, status=status.HTTP_200_OK)
        
        except RoomBooking.DoesNotExist:
            return Response(
                {'error': 'Booking not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )
    
    @action(detail=False, methods=['get'])
    def statistics(self, request):
        """Get booking statistics for dashboard"""
        total_bookings = RoomBooking.objects.count()
        confirmed_bookings = RoomBooking.objects.filter(status='CONFIRMED').count()
        checked_in = RoomBooking.objects.filter(status='CHECKED_IN').count()
        pending = RoomBooking.objects.filter(status='PENDING').count()
        
        return Response({
            'total_bookings': total_bookings,
            'confirmed_bookings': confirmed_bookings,
            'checked_in': checked_in,
            'pending': pending,
            'occupancy_rate': f"{(confirmed_bookings + checked_in) / max(total_bookings, 1) * 100:.1f}%"
        })
