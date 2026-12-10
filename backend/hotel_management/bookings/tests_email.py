from datetime import date, timedelta
from decimal import Decimal
from unittest import mock

from django.test import TestCase, override_settings

from hotel_management.rooms.models import Room, Hotel
from .models import RoomBooking
from .services import email_service


class BookingConfirmationEmailTests(TestCase):
    def setUp(self):
        self.hotel = Hotel.objects.create(
            name="Kelvina Hotel",
            address="No 10 Chief Chung St",
            phone="+2348146800508",
            email="manager@kelvinahotel.com",
        )
        self.room = Room.objects.create(
            hotel=self.hotel,
            room_number="101",
            room_type="Standard",
            price_per_night=Decimal("25000.00"),
            capacity=2,
        )
        self.booking = RoomBooking.objects.create(
            guest_name="Ada Obi",
            guest_email="ada@example.com",
            guest_phone="+2348000000000",
            room=self.room,
            check_in=date.today() + timedelta(days=1),
            check_out=date.today() + timedelta(days=3),
            number_of_nights=2,
            total_price=Decimal("50000.00"),
        )

    @override_settings(
        EMAILJS_SERVICE_ID="",
        EMAILJS_TEMPLATE_ID="",
        EMAILJS_PUBLIC_KEY="",
        EMAILJS_PRIVATE_KEY="",
    )
    def test_skips_when_not_configured(self):
        with mock.patch("requests.post") as post:
            sent = email_service.send_booking_confirmation(self.booking)
        self.assertFalse(sent)
        post.assert_not_called()

    @override_settings(
        EMAILJS_SERVICE_ID="service_x",
        EMAILJS_TEMPLATE_ID="template_x",
        EMAILJS_PUBLIC_KEY="public_x",
        EMAILJS_PRIVATE_KEY="",
    )
    def test_sends_when_configured(self):
        response = mock.Mock(status_code=200, text="OK")
        with mock.patch("requests.post", return_value=response) as post:
            sent = email_service.send_booking_confirmation(self.booking)

        self.assertTrue(sent)
        post.assert_called_once()
        payload = post.call_args.kwargs["json"]
        self.assertEqual(payload["service_id"], "service_x")
        params = payload["template_params"]
        self.assertEqual(params["to_email"], "ada@example.com")
        self.assertEqual(params["booking_reference"], self.booking.reference)

        # The EmailJS template body is {{{html}}}, so a real, non-empty body
        # must be sent — an empty html is the bug this guards against.
        self.assertIn("<!DOCTYPE html>", params["html"])
        self.assertIn(self.booking.reference, params["html"])
        self.assertIn("Ada", params["html"])
        self.assertIn("Total", params["html"])
        self.assertIn(self.booking.reference, params["plain"])
        self.assertTrue(params["subject"])
        self.assertNotIn("{{{", params["html"])

    @override_settings(
        EMAILJS_SERVICE_ID="service_x",
        EMAILJS_TEMPLATE_ID="template_x",
        EMAILJS_PUBLIC_KEY="public_x",
        EMAILJS_PRIVATE_KEY="private_x",
    )
    def test_includes_private_key_when_set(self):
        response = mock.Mock(status_code=200, text="OK")
        with mock.patch("requests.post", return_value=response) as post:
            email_service.send_booking_confirmation(self.booking)
        self.assertEqual(post.call_args.kwargs["json"]["accessToken"], "private_x")

    @override_settings(
        EMAILJS_SERVICE_ID="service_x",
        EMAILJS_TEMPLATE_ID="template_x",
        EMAILJS_PUBLIC_KEY="public_x",
        EMAILJS_PRIVATE_KEY="",
    )
    def test_returns_false_on_api_error(self):
        response = mock.Mock(status_code=422, text="bad recipient")
        with mock.patch("requests.post", return_value=response):
            sent = email_service.send_booking_confirmation(self.booking)
        self.assertFalse(sent)


class EmailStayWordingTests(TestCase):
    """Regression: published times (18:00/12:00) and no raw "0 nights".

    Florence's test booking (screenshot, 2026-12-10) arrived by email
    saying check-in 14:00 / check-out 11:00 and "0 nights" in one place
    but "1 night" in another. Same-day rates store number_of_nights=0;
    the template must render a consistent stay label from rate_type.
    """

    def setUp(self):
        self.hotel = Hotel.objects.create(
            name="Kelvina Hotel",
            address="No 10 Chief Chung St",
            phone="+2348146800508",
            email="manager@kelvinahotel.com",
        )
        self.room = Room.objects.create(
            hotel=self.hotel,
            room_number="D2",
            room_type="Standard",
            price_per_night=Decimal("7500.00"),
            capacity=2,
        )

    def _booking(self, **kw):
        defaults = dict(
            guest_name="Florence",
            guest_email="florence@example.com",
            guest_phone="+2348000000000",
            room=self.room,
            check_in=date(2026, 12, 10),
            check_out=date(2026, 12, 11),
            number_of_guests=1,
            total_price=Decimal("7500.00"),
        )
        defaults.update(kw)
        return RoomBooking.objects.create(**defaults)

    def _render(self, booking):
        from .services.email_templates import build_html, build_plain

        return {
            "html": build_html(booking, hotel=self.hotel),
            "plain": build_plain(booking, hotel=self.hotel),
        }

    def test_overnight_uses_published_6pm_and_12pm(self):
        booking = self._booking(number_of_nights=1, rate_type="NIGHT")
        rendered = self._render(booking)
        for body in (rendered["html"], rendered["plain"]):
            self.assertIn("18:00", body)
            self.assertIn("12:00", body)
            self.assertNotIn("14:00", body)
            self.assertNotIn("11:00", body)
            self.assertNotIn("0 nights", body)
            self.assertIn("1 night", body)

    def test_half_day_never_shows_zero_nights(self):
        booking = self._booking(
            number_of_nights=0, rate_type="HALF_DAY", total_price=Decimal("7500.00")
        )
        rendered = self._render(booking)
        for body in (rendered["html"], rendered["plain"]):
            self.assertNotIn("0 nights", body)
            self.assertIn("1 day", body)
            self.assertIn("18:00", body)
            self.assertIn("12:00", body)
        self.assertIn("Half-day", rendered["plain"])

    def test_short_rest_never_shows_zero_nights(self):
        booking = self._booking(number_of_nights=0, rate_type="SHORT_REST")
        rendered = self._render(booking)
        for body in (rendered["html"], rendered["plain"]):
            self.assertNotIn("0 nights", body)
            self.assertIn("1 day", body)
        self.assertIn("Short rest", rendered["plain"])

    def test_multi_night_label_matches_dates(self):
        booking = self._booking(
            check_in=date(2026, 12, 10),
            check_out=date(2026, 12, 12),
            number_of_nights=2,
            rate_type="NIGHT",
            total_price=Decimal("15000.00"),
        )
        rendered = self._render(booking)
        self.assertIn("2 nights", rendered["html"])
        self.assertIn("following day", rendered["html"])


class PasswordResetEmailTests(TestCase):
    """The branded admin reset email must follow the same structure as
    booking mail: 600px table, inline CSS, no exclamation marks."""

    def test_reset_email_structure(self):
        from hotel_management.bookings.services.email_templates import (
            build_password_reset_html,
        )

        html = build_password_reset_html(
            "https://kelvinahotel.vercel.app/admin/reset-password?code=x"
        )
        self.assertIn("Kelvina Hotel", html)
        self.assertIn("Reset your admin password", html)
        self.assertIn("Reset my password", html)
        self.assertIn("https://kelvinahotel.vercel.app/admin/reset-password", html)
        self.assertIn("Did not request this", html)
        self.assertIn("+234 814 680 0508", html)
        # Same 600px table house style as booking mail, zero images.
        self.assertIn("width:600px", html)
        self.assertNotIn("<img", html)
        # No exclamation marks in copy (the DOCTYPE's own bang is exempt).
        body = html.split('<body', 1)[1]
        self.assertNotIn("!", body)
