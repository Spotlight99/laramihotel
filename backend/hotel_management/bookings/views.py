import threading

from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from django.utils import timezone
from django.db.models import Q
from .models import RoomBooking, Invoice, HouseKeeping
from .services.booking_service import BookingService
from .services.room_status import sync_room_status
from .services.email_service import send_booking_confirmation
from .serializers import (
    RoomBookingSerializer,
    InvoiceSerializer,
    HouseKeepingSerializer
)
from hotel_management.rooms.models import Room
from ..api.permissions import user_is_manager, IsManager
from ..api.audit import record_audit, diff_changes

# Fields safe to expose anonymously when checking a room's booked dates.
PUBLIC_AVAILABILITY_FIELDS = ('id', 'room_id', 'check_in', 'check_out', 'status')


class RoomBookingViewSet(viewsets.ModelViewSet):
    serializer_class = RoomBookingSerializer
    permission_classes = [AllowAny]

    # Guests create and read bookings, and use the custom POST actions below.
    # There is no public update/delete: writes go through manager endpoints or
    # the explicit, validated actions.
    http_method_names = ["get", "post", "head", "options"]

    def _is_manager(self):
        return user_is_manager(self.request.user)

    def get_queryset(self):
        if self._is_manager():
            return RoomBooking.objects.all()
        if self.request.user.is_authenticated:
            return RoomBooking.objects.filter(
                guest_id=str(self.request.user.pk)
            )
        # A booking id is the guest's reference (used in /reservation?id=…),
        # so single-booking lookups stay public. Listing does not.
        if self.action == "retrieve":
            return RoomBooking.objects.all()
        room_id = self.request.query_params.get("room_id")
        if room_id and self.action == "list":
            return RoomBooking.objects.filter(room_id=room_id)
        return RoomBooking.objects.none()

    def list(self, request, *args, **kwargs):
        """Managers see all bookings; guests their own; anonymous callers get
        a PII-free availability projection for a single room."""
        if self._is_manager() or request.user.is_authenticated:
            return super().list(request, *args, **kwargs)

        room_id = request.query_params.get('room_id')
        if not room_id:
            return Response(
                {'error': 'Authentication required'},
                status=status.HTTP_403_FORBIDDEN,
            )

        bookings = RoomBooking.objects.filter(room_id=room_id).values(
            *PUBLIC_AVAILABILITY_FIELDS
        )
        return Response(list(bookings))

    def _proof_matches(self, booking):
        """True when the caller supplied the booking's email or phone."""
        email = (self.request.query_params.get("email")
                 or self.request.data.get("email") or "").strip().lower()
        phone = (self.request.query_params.get("phone")
                 or self.request.data.get("phone") or "").strip()
        return bool(
            (email and email == (booking.guest_email or "").lower())
            or (phone and phone == (booking.guest_phone or "").strip())
        )

    def _can_view(self, booking):
        if self._is_manager():
            return True
        if (self.request.user.is_authenticated
                and str(booking.guest_id) == str(self.request.user.pk)):
            return True
        return self._proof_matches(booking)

    def retrieve(self, request, *args, **kwargs):
        """Single-booking lookup.

        A booking id is guessable (sequential integers), so an anonymous
        caller must also prove ownership with the booking's email or phone.
        Managers and the booking's own account holder always see it.
        """
        booking = self.get_object()
        if not self._can_view(booking):
            return Response(
                {"error": "Provide the booking's email or phone to view it."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(self.get_serializer(booking).data)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        try:
            room = Room.objects.get(
                id=serializer.validated_data["room_id"]
            )
        except Room.DoesNotExist:
            return Response(
                {"error": "Room not found"},
                status=status.HTTP_404_NOT_FOUND
            )

        booking = BookingService.create_booking(
            room=room,
            guest_name=serializer.validated_data["guest_name"],
            guest_email=serializer.validated_data["guest_email"],
            guest_phone=serializer.validated_data["guest_phone"],
            guest_id=(
                str(request.user.pk)
                if request.user.is_authenticated
                else ""
            ),
            check_in=serializer.validated_data["check_in"],
            check_out=serializer.validated_data["check_out"],
            rate_type=serializer.validated_data.get("rate_type", "NIGHT"),
            number_of_guests=serializer.validated_data.get(
                "number_of_guests", 1
            ),
            special_requests=serializer.validated_data.get(
                "special_requests", ""
            ),
        )

        invoice = booking.invoice
        sync_room_status(booking.room)

        record_audit(
            request.user,
            category="booking",
            action="created",
            event="booking.created",
            summary=(
                f"new booking {booking.reference} "
                f"for {booking.guest_name} (Room {booking.room.room_number}, "
                f"₦{booking.total_price})"
            ),
            object_type="RoomBooking",
            object_id=booking.id,
        )

        # Send the confirmation in a background thread so a slow EmailJS call
        # never delays or fails the booking response.
        threading.Thread(
            target=send_booking_confirmation,
            args=(booking,),
            daemon=True,
        ).start()

        return Response(
            {
                "booking": RoomBookingSerializer(booking).data,
                "invoice": InvoiceSerializer(invoice).data,
                "payment_link": self._generate_whatsapp_link(
                    booking,
                    invoice
                ),
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["get"], permission_classes=[AllowAny])
    def search(self, request):
        guest_email = request.query_params.get("email")
        guest_phone = request.query_params.get("phone")

        if not (guest_email or guest_phone):
            return Response(
                {"error": "Email or phone required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        query = Q()

        if guest_email:
            query |= Q(guest_email=guest_email)

        if guest_phone:
            query |= Q(guest_phone=guest_phone)

        bookings = RoomBooking.objects.filter(query)

        return Response(
            RoomBookingSerializer(bookings, many=True).data
        )

    @action(detail=True, methods=["get"], permission_classes=[AllowAny])
    def payment_link(self, request, pk=None):
        """Generate the WhatsApp payment link for a booking.

        The message embeds the guest's name, email and phone, so an anonymous
        caller must prove ownership (email or phone) like the retrieve action.
        """
        try:
            booking = RoomBooking.objects.get(pk=pk)

            if not self._can_view(booking):
                return Response(
                    {"error": "Provide the booking's email or phone to view it."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            # Get or create invoice
            invoice = BookingService.create_invoice(booking)

            payment_link = self._generate_whatsapp_link(booking, invoice)

            return Response({
                "payment_link": payment_link,
                "booking_id": booking.id,
                "total_amount": float(booking.total_price),
            })
        except RoomBooking.DoesNotExist:
            return Response(
                {"error": "Booking not found"},
                status=status.HTTP_404_NOT_FOUND
            )

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def confirm_payment(self, request, pk=None):
        booking = self.get_object()

        before_payment = {
            "payment_status": booking.payment_status,
            "amount_paid": booking.amount_paid,
            "status": booking.status,
        }
        booking.payment_status = "PAID"
        booking.amount_paid = booking.total_price
        if booking.status == "PENDING":
            booking.status = "CONFIRMED"
        booking.save()
        record_audit(
            request.user,
            category="payment",
            action="updated",
            event="payment.marked_paid",
            summary=(
                f"marked booking {booking.reference} as paid "
                f"₦{booking.total_price} ({booking.guest_name}, "
                f"Room {booking.room.room_number})"
            ),
            object_type="RoomBooking",
            object_id=booking.id,
            changes=diff_changes(
                booking,
                ["payment_status", "amount_paid", "status"],
                before=before_payment,
            ),
        )

        if hasattr(booking, "invoice"):
            invoice = booking.invoice
            invoice.payment_status = "PAID"
            invoice.payment_date = timezone.now()
            invoice.save()

        return Response(
            {
                "message": "Payment confirmed",
                "booking": RoomBookingSerializer(booking).data,
            }
        )

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def check_in(self, request, pk=None):
        booking = self.get_object()

        if booking.status != "CONFIRMED":
            return Response(
                {"error": "Only confirmed bookings can be checked in"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        previous_status = booking.status
        booking.status = "CHECKED_IN"
        booking.save()
        record_audit(
            request.user,
            category="booking",
            action="updated",
            event="booking.checked_in",
            summary=(
                f"checked in {booking.guest_name} "
                f"(Room {booking.room.room_number}, {booking.reference})"
            ),
            object_type="RoomBooking",
            object_id=booking.id,
            changes={"status": {"old": previous_status, "new": "CHECKED_IN"}},
        )

        BookingService.create_housekeeping(booking)
        sync_room_status(booking.room)

        return Response(
            {
                "message": "Guest checked in",
                "booking": RoomBookingSerializer(booking).data,
            }
        )

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated])
    def check_out(self, request, pk=None):
        booking = self.get_object()

        if booking.status != "CHECKED_IN":
            return Response(
                {"error": "Only checked-in bookings can be checked out"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        previous_status = booking.status
        booking.status = "CHECKED_OUT"
        booking.save()
        record_audit(
            request.user,
            category="booking",
            action="updated",
            event="booking.checked_out",
            summary=(
                f"checked out {booking.guest_name} "
                f"(Room {booking.room.room_number}, {booking.reference})"
            ),
            object_type="RoomBooking",
            object_id=booking.id,
            changes={"status": {"old": previous_status, "new": "CHECKED_OUT"}},
        )

        sync_room_status(booking.room)

        if hasattr(booking, "housekeeping"):
            housekeeping = booking.housekeeping
            housekeeping.status = "COMPLETED"
            housekeeping.check_out_date = timezone.now().date()
            housekeeping.save()

        return Response(
            {
                "message": "Guest checked out",
                "booking": RoomBookingSerializer(booking).data,
            }
        )

    @action(detail=True, methods=["post"], permission_classes=[AllowAny])
    def cancel(self, request, pk=None):
        """Cancel a booking. Only PENDING and CONFIRMED bookings can be cancelled.

        Guests cancel without an account, so a booking id alone must not be
        enough: the caller has to prove ownership with the booking's email or
        phone (the same identifiers the lookup/search flow already requires).
        Managers may cancel any booking.
        """
        try:
            booking = RoomBooking.objects.get(pk=pk)

            if not user_is_manager(request.user):
                email = (request.data.get("email") or "").strip().lower()
                phone = (request.data.get("phone") or "").strip()
                owns_booking = (
                    (email and email == (booking.guest_email or "").lower())
                    or (phone and phone == (booking.guest_phone or "").strip())
                )
                if not owns_booking:
                    return Response(
                        {"error": "Provide the booking's email or phone to cancel."},
                        status=status.HTTP_403_FORBIDDEN,
                    )

            # Validate cancellation is allowed
            if booking.status not in ["PENDING", "CONFIRMED"]:
                return Response(
                    {
                        "error": f"Cannot cancel booking with status {booking.status}. "
                        "Only PENDING and CONFIRMED bookings can be cancelled."
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Update booking status
            previous_status = booking.status
            booking.status = "CANCELLED"
            booking.save()
            record_audit(
                request.user,
                category="booking",
                action="updated",
                event="booking.cancelled",
                summary=(
                    f"cancelled booking {booking.reference} "
                    f"for {booking.guest_name} (Room {booking.room.room_number})"
                ),
                object_type="RoomBooking",
                object_id=booking.id,
                changes={"status": {"old": previous_status, "new": "CANCELLED"}},
            )

            # Update invoice if exists. "CANCELLED" is a stay status, not a
            # payment status: a cancelled booking that had money paid is
            # refunded, otherwise it simply stays unpaid.
            if hasattr(booking, "invoice"):
                invoice = booking.invoice
                invoice.payment_status = (
                    "REFUNDED" if booking.amount_paid and booking.amount_paid > 0 else "UNPAID"
                )
                invoice.save()

            sync_room_status(booking.room)

            return Response(
                {
                    "message": "Booking cancelled successfully",
                    "booking": RoomBookingSerializer(booking).data,
                }
            )
        except RoomBooking.DoesNotExist:
            return Response(
                {"error": "Booking not found"},
                status=status.HTTP_404_NOT_FOUND
            )

    @staticmethod
    def _generate_whatsapp_link(booking, invoice):
        hotel = booking.room.hotel
        manager_whatsapp = (
            (hotel.manager_whatsapp or "")
            .replace("+", "")
            .replace(" ", "")
            .replace("-", "")
        )

        default_message = f"""
*{hotel.name} - Booking Confirmation*

Guest: {booking.guest_name}
Email: {booking.guest_email}
Phone: {booking.guest_phone}
Room: {booking.room.room_number}
Check-in: {booking.check_in}
Check-out: {booking.check_out}
Total: ₦{booking.total_price}
Invoice: {invoice.invoice_number}

Please confirm this booking.
"""

        # A manager can customise the message in the admin portal. When they
        # have, honour their wording with placeholder substitution; otherwise
        # fall back to the built-in confirmation text.
        template = (getattr(hotel, "payment_template", "") or "").strip()
        if template:
            values = {
                "hotel_name": hotel.name,
                "guest_name": booking.guest_name,
                "guest_email": booking.guest_email,
                "guest_phone": booking.guest_phone,
                "room": booking.room.room_number,
                "check_in": str(booking.check_in),
                "check_out": str(booking.check_out),
                "nights": str(booking.number_of_nights),
                "total": f"₦{booking.total_price}",
                "invoice": invoice.invoice_number,
                "booking_reference": invoice.invoice_number,
                # No card gateway is connected, so a "{payment_link}" slot
                # falls back to the reference the guest quotes when paying.
                "payment_link": invoice.invoice_number,
            }
            message = template
            for key, value in values.items():
                message = message.replace("{" + key + "}", str(value))
        else:
            message = default_message

        return (
            f"https://wa.me/{manager_whatsapp}"
            f"?text={message.replace(chr(10), '%0A').replace(' ', '%20')}"
        )


class InvoiceViewSet(viewsets.ModelViewSet):
    serializer_class = InvoiceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Invoice.objects.filter(
            booking__guest_id=str(self.request.user.pk)
        )


class HouseKeepingViewSet(viewsets.ModelViewSet):
    queryset = HouseKeeping.objects.all()
    serializer_class = HouseKeepingSerializer
    permission_classes = [IsAuthenticated, IsManager]