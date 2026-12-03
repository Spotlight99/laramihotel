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
