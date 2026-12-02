from decimal import Decimal

from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import JSONParser
from .models import RoomBooking, Invoice, PAYMENT_STATUS
from .serializers import RoomBookingSerializer, InvoiceSerializer
from .services.room_status import sync_room_status
from ..api.authentication import SupabaseAuthentication
from ..api.permissions import IsManager
from django.utils import timezone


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
            booking.status = 'CONFIRMED'
            booking.save()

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

            booking.status = 'CHECKED_IN'
            booking.save()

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

            booking.payment_status = new_status
            booking.amount_paid = amount_paid
            booking.save(update_fields=['payment_status', 'amount_paid'])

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
            booking.status = 'CHECKED_OUT'
            booking.save()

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
            booking.status = 'CANCELLED'
            booking.save()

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
