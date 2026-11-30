"""Tests for the manager booking lifecycle: check-in, check-out, mark-paid.

These endpoints are the admin side of the stay flow. They were previously
untested, which is how the dead-end (checkout offered on CONFIRMED but rejected
by the API, no check-in action at all) slipped through. Each test drives the
real URL through DRF with a stubbed manager permission.
"""

from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from hotel_management.rooms.models import Hotel, Room

from .models import RoomBooking


class AdminBookingLifecycleTests(TestCase):
    def setUp(self):
        self.hotel = Hotel.objects.create(
            name="Kelvina Hotel",
            address="No 10 Chief Chung Street",
            phone="+2348146800508",
            email="manager@kelvinahotel.com",
            manager_whatsapp="+2348146800508",
        )
        self.room = Room.objects.create(
            room_number="10",
            room_type="DELUXE",
            price_per_night=Decimal("35000.00"),
            status="AVAILABLE",
            description="Test room",
            image_url="",
            amenities="AC",
            hotel=self.hotel,
        )
        self.booking = RoomBooking.objects.create(
            guest_name="Test Guest",
            guest_email="guest@example.com",
            guest_phone="+2348000000000",
            room=self.room,
            check_in=date.today(),
            check_out=date.today() + timedelta(days=2),
            number_of_guests=1,
            status="CONFIRMED",
            payment_status="UNPAID",
            total_price=Decimal("70000.00"),
            amount_paid=Decimal("0.00"),
        )
        self.client = APIClient()
        self.manager = User.objects.create_user(username="manager-user", password="x")

    def _patch(self, action, data=None):
        self.client.force_authenticate(user=self.manager)
        with patch(
            "hotel_management.bookings.admin_views.IsManager.has_permission",
            return_value=True,
        ):
            return self.client.patch(
                f"/api/admin/bookings/{self.booking.id}/{action}/",
                data or {},
                format="json",
            )

    def _call(self, action):
        return self._patch(action)

    def test_check_in_moves_confirmed_to_checked_in(self):
        resp = self._call("check_in_guest")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, "CHECKED_IN")

    def test_check_out_requires_checked_in(self):
        # CONFIRMED cannot check out directly — this was the old dead-end.
        resp = self._call("checkout_guest")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST, resp.content)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, "CONFIRMED")

    def test_check_out_after_check_in_succeeds(self):
        self._call("check_in_guest")
        resp = self._call("checkout_guest")
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, "CHECKED_OUT")

    def test_mark_paid_accepts_valid_status_and_sets_amount(self):
        resp = self._call("mark_paid")  # default -> PAID, full total
        self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.payment_status, "PAID")
        self.assertEqual(self.booking.amount_paid, self.booking.total_price)

    def test_mark_paid_rejects_invalid_status(self):
        resp = self._patch("mark_paid", {"payment_status": "COMPLETED"})
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST, resp.content)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.payment_status, "UNPAID")
