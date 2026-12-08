from datetime import date, timedelta

from rest_framework import serializers
from .models import RoomBooking, Invoice, HouseKeeping
from .services.availability import check_room_availability, validate_booking_dates
from .services.exceptions import InvalidBookingDates, RoomUnavailable
from hotel_management.rooms.serializers import RoomSerializer

# Rate types that book a single calendar day rather than a night range.
SAME_DAY_RATES = ("HALF_DAY", "SHORT_REST")


class RoomBookingSerializer(serializers.ModelSerializer):
    room = RoomSerializer(read_only=True)
    room_id = serializers.IntegerField(write_only=True)

    class Meta:
        model = RoomBooking
        fields = [
            "id",
            "reference",
            "guest_name",
            "guest_email",
            "guest_phone",
            "guest_id",
            "room",
            "room_id",
            "check_in",
            "check_out",
            "rate_type",
            "number_of_guests",
            "special_requests",
            "status",
            "total_price",
            "vat_amount",
            "amount_paid",
            "number_of_nights",
            "payment_status",
            "payment_reference",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "reference",
            "guest_id",
            "status",
            "total_price",
            "vat_amount",
            "amount_paid",
            "number_of_nights",
            "payment_status",
            "payment_reference",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        check_in = attrs.get("check_in")
        check_out = attrs.get("check_out")
        room_id = attrs.get("room_id")
        number_of_guests = attrs.get("number_of_guests", 1)
        rate_type = attrs.get("rate_type") or "NIGHT"

        # Same-day rates (half day / short rest) book one calendar day. The
        # guest supplies a single date; we store a one-day window so the room
        # is blocked for that day and the overlap rule still applies.
        if rate_type in SAME_DAY_RATES:
            if check_in is None:
                raise serializers.ValidationError(
                    "Please choose a date for this stay."
                )
            if check_out is None or check_out <= check_in:
                check_out = check_in + timedelta(days=1)
                attrs["check_out"] = check_out
            else:
                # A same-day stay can only span that single day.
                if (check_out - check_in).days != 1:
                    raise serializers.ValidationError(
                        "A half-day or short-rest stay is a single day."
                    )

        # Validate date logic
        try:
            validate_booking_dates(check_in, check_out)
        except InvalidBookingDates as exc:
            raise serializers.ValidationError(str(exc))

        # New bookings cannot start in the past.
        if self.instance is None and check_in and check_in < date.today():
            raise serializers.ValidationError(
                "Check-in date cannot be in the past."
            )

        # Guest count must be sensible.
        if number_of_guests is None or number_of_guests < 1:
            raise serializers.ValidationError(
                "At least one guest is required."
            )

        # Validate room availability (prevent double booking) and capacity.
        if room_id and check_in and check_out:
            room = RoomBooking._meta.get_field("room").related_model.objects.filter(
                pk=room_id
            ).first()
            if room:
                if rate_type == "HALF_DAY" and room.half_day_price is None:
                    raise serializers.ValidationError(
                        f"Room {room.room_number} does not offer a half-day rate."
                    )
                if rate_type == "SHORT_REST" and room.short_rest_price is None:
                    raise serializers.ValidationError(
                        f"Room {room.room_number} does not offer a short-rest rate."
                    )
                if room.capacity and number_of_guests > room.capacity:
                    raise serializers.ValidationError(
                        f"Room {room.room_number} sleeps up to "
                        f"{room.capacity} guests."
                    )
                try:
                    check_room_availability(
                        room,
                        check_in,
                        check_out,
                    )
                except RoomUnavailable as exc:
                    raise serializers.ValidationError(str(exc))

        return attrs


class InvoiceSerializer(serializers.ModelSerializer):
    booking = RoomBookingSerializer(read_only=True)

    class Meta:
        model = Invoice
        fields = [
            "id",
            "booking",
            "invoice_number",
            "room_charge",
            "additional_charges",
            "discount",
            "total_amount",
            "payment_method",
            "payment_status",
            "payment_date",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "invoice_number",
            "created_at",
            "updated_at",
        ]


class HouseKeepingSerializer(serializers.ModelSerializer):
    class Meta:
        model = HouseKeeping
        fields = [
            "id",
            "booking",
            "room",
            "check_in_date",
            "check_out_date",
            "status",
            "notes",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "created_at",
            "updated_at",
        ]