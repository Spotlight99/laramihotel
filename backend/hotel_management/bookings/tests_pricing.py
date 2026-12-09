from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase

from .models import RoomBooking
from .services.pricing import calculate_booking_price
from .services.booking_service import BookingService
from .services.availability import is_room_available
from hotel_management.rooms.models import Room, Hotel


class PricingServiceTests(TestCase):
    """Pricing service unit tests."""

    def setUp(self):
        self.hotel = Hotel.objects.create(
            name="Pricing Hotel",
            address="123 Pricing Lane",
            phone="+1111111111",
            email="pricing@example.com",
            manager_whatsapp="+1111111111",
        )

        self.room = Room.objects.create(
            hotel=self.hotel,
            room_number="301",
            room_type="STANDARD",
            price_per_night=Decimal("150.50"),
            status='AVAILABLE',
            capacity=2,
            amenities='',
            description='Pricing test room',
            image_url='',
        )

        self.check_in = date.today() + timedelta(days=5)
        self.check_out = self.check_in + timedelta(days=3)

    def test_calculate_booking_price_returns_nights_and_total(self):
        pricing = calculate_booking_price(self.room, self.check_in, self.check_out)

        self.assertEqual(pricing["nights"], 3)
        self.assertEqual(pricing["total"], Decimal("451.50"))
        self.assertIsInstance(pricing["total"], Decimal)

    def test_total_is_vat_inclusive(self):
        """Prices are VAT-inclusive: total is exactly rate x nights, and the
        VAT portion is embedded in it (not added on top)."""
        pricing = calculate_booking_price(self.room, self.check_in, self.check_out)

        self.assertEqual(pricing["total"], Decimal("451.50"))
        self.assertEqual(pricing["vat_included"], Decimal("31.50"))
        self.assertLess(pricing["vat_included"], pricing["total"])

    def test_calculate_booking_price_handles_one_night(self):
        pricing = calculate_booking_price(
            self.room,
            self.check_in,
            self.check_in + timedelta(days=1),
        )

        self.assertEqual(pricing["nights"], 1)
        self.assertEqual(pricing["total"], Decimal("150.50"))

    def test_calculate_booking_price_uses_decimal_room_price(self):
        self.room.price_per_night = Decimal("199.99")
        self.room.save()

        pricing = calculate_booking_price(
            self.room,
            self.check_in,
            self.check_in + timedelta(days=2),
        )

        self.assertEqual(pricing["nights"], 2)
        self.assertEqual(pricing["total"], Decimal("399.98"))

    def test_calculate_booking_price_raises_for_same_day_booking(self):
        with self.assertRaises(ValueError):
            calculate_booking_price(self.room, self.check_in, self.check_in)

    def test_calculate_booking_price_raises_for_checkout_before_checkin(self):
        with self.assertRaises(ValueError):
            calculate_booking_price(self.room, self.check_out, self.check_in)

    def test_booking_service_uses_pricing_service_for_total(self):
        with patch(
            "hotel_management.bookings.services.booking_service.calculate_booking_price"
        ) as mock_calculate:
            mock_calculate.return_value = {
                "nights": 3,
                "rate_type": "NIGHT",
                "total": Decimal("451.50"),
                "vat_included": Decimal("0.00"),
            }

            booking = BookingService.create_booking(
                room=self.room,
                guest_name="John Doe",
                guest_email="john@example.com",
                guest_phone="+1234567890",
                guest_id="user-pricing",
                check_in=self.check_in,
                check_out=self.check_out,
                number_of_guests=1,
                special_requests="",
            )

            mock_calculate.assert_called_once_with(
                self.room, self.check_in, self.check_out, rate_type="NIGHT")
            self.assertEqual(booking.number_of_nights, 3)
            self.assertEqual(booking.total_price, Decimal("451.50"))

    def test_booking_service_records_pricing_values_in_booking(self):
        booking = BookingService.create_booking(
            room=self.room,
            guest_name="Jane Doe",
            guest_email="jane@example.com",
            guest_phone="+0987654321",
            guest_id="user-pricing-2",
            check_in=self.check_in,
            check_out=self.check_out,
            number_of_guests=1,
            special_requests="",
        )

        self.assertEqual(booking.number_of_nights, 3)
        self.assertEqual(booking.total_price, Decimal("451.50"))

    def test_booking_service_records_decimal_total_price(self):
        booking = BookingService.create_booking(
            room=self.room,
            guest_name="Sam Example",
            guest_email="sam@example.com",
            guest_phone="+2222222222",
            guest_id="user-pricing-3",
            check_in=self.check_in,
            check_out=self.check_out,
            number_of_guests=1,
            special_requests="",
        )

        self.assertIsInstance(booking.total_price, Decimal)
        self.assertEqual(booking.total_price, Decimal("451.50"))


class RateTierTests(TestCase):
    """Half-day and short-rest rates."""

    def setUp(self):
        self.hotel = Hotel.objects.create(
            name="Tier Hotel", address="1 Tier Rd", phone="+1",
            email="tier@example.com", manager_whatsapp="+1",
        )
        self.room = Room.objects.create(
            hotel=self.hotel, room_number="T1", room_type="STANDARD",
            price_per_night=Decimal("19000.00"),
            half_day_price=Decimal("13000.00"),
            short_rest_price=Decimal("13000.00"),
            status='AVAILABLE', capacity=2,
        )
        self.day = date.today() + timedelta(days=10)

    def test_half_day_charges_flat_price_and_zero_nights(self):
        pricing = calculate_booking_price(
            self.room, self.day, self.day, rate_type="HALF_DAY")
        self.assertEqual(pricing["nights"], 0)
        self.assertEqual(pricing["total"], Decimal("13000.00"))
        self.assertEqual(pricing["rate_type"], "HALF_DAY")

    def test_short_rest_charges_flat_price(self):
        pricing = calculate_booking_price(
            self.room, self.day, self.day, rate_type="SHORT_REST")
        self.assertEqual(pricing["total"], Decimal("13000.00"))

    def test_night_rate_ignores_half_day_columns(self):
        pricing = calculate_booking_price(
            self.room, self.day, self.day + timedelta(days=2), rate_type="NIGHT")
        self.assertEqual(pricing["nights"], 2)
        self.assertEqual(pricing["total"], Decimal("38000.00"))

    def test_room_without_half_day_price_rejects_half_day(self):
        plain = Room.objects.create(
            hotel=self.hotel, room_number="T2", room_type="STANDARD",
            price_per_night=Decimal("19000.00"), status='AVAILABLE', capacity=2,
        )
        with self.assertRaises(ValueError):
            calculate_booking_price(plain, self.day, self.day, rate_type="HALF_DAY")

    def test_half_day_booking_blocks_the_day_for_overnight(self):
        # A half-day booking on the day blocks an overnight booking that night.
        RoomBooking.objects.create(
            guest_name="A", guest_email="a@x.com", guest_phone="1",
            room=self.room, check_in=self.day,
            check_out=self.day + timedelta(days=1),
            rate_type="HALF_DAY", number_of_guests=1,
            number_of_nights=0, total_price=Decimal("13000.00"),
            status="CONFIRMED",
        )
        self.assertFalse(is_room_available(
            self.room, self.day, self.day + timedelta(days=1)))

    def test_room_without_short_rest_price_rejects_short_rest(self):
        # A half-day room must not be sold a short rest just because the two
        # prices happen to match on the rate card.
        half_day_only = Room.objects.create(
            hotel=self.hotel, room_number="T3", room_type="STANDARD",
            price_per_night=Decimal("19000.00"),
            half_day_price=Decimal("13000.00"),
            status='AVAILABLE', capacity=2,
        )
        with self.assertRaises(ValueError):
            calculate_booking_price(
                half_day_only, self.day, self.day, rate_type="SHORT_REST")
