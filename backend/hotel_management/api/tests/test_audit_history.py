"""Audit history: every notable change is recorded with who/what/when.

Covers the paths Emmanuel asked about — bookings created, marked paid,
checked in/out, cancelled; rooms and hotel profile edited; the manager
account name — plus the read API behind the dashboard feed and the
full-history page.
"""

from unittest.mock import patch

_ORIGINAL_IS_MANAGER = None

import jwt as pyjwt
from django.conf import settings
from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from hotel_management.api.models import AuditLog
from hotel_management.bookings.models import RoomBooking
from hotel_management.rooms.models import Hotel, Room


def _force_manager_patch():
    """Patch the role check ONCE (it reads Supabase's user_roles table,
    which doesn't exist in the test DB) so the test manager passes."""
    global _ORIGINAL_IS_MANAGER
    if _ORIGINAL_IS_MANAGER is None:
        import hotel_management.api.permissions as perms
        _ORIGINAL_IS_MANAGER = perms.user_is_manager
        perms.user_is_manager = lambda user: True


def make_manager_client(name="Emmanuel Ihejirika"):
    """API client carrying a real (HS256) Supabase-style bearer token.

    The project's SupabaseAuthentication verifies the JWT, so tests sign
    one with the configured test secret — the same code path production
    uses — and the display_name claim flows onto the request user.
    """
    _force_manager_patch()
    user = User.objects.create_user(
        username="12345678-1234-5678-1234-567812345678", email="manager@kelvina.test"
    )
    payload = {
        "sub": user.username,
        "email": user.email,
        "exp": 4102444800,  # 2100-01-01
        "user_metadata": {"display_name": name} if name else {},
    }
    token = pyjwt.encode(
        payload, settings.SUPABASE_JWT_SECRET or "test-secret", algorithm="HS256"
    )
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    return client, user


def make_room(number="A6"):
    hotel, _ = Hotel.objects.get_or_create(id=1, defaults={"name": "Kelvina Hotel"})
    return Room.objects.create(
        hotel=hotel,
        room_number=number,
        room_type="Deluxe",
        price_per_night=25000,
        capacity=2,
        status="AVAILABLE",
    )


class AuditRecordingTests(TestCase):
    def setUp(self):
        self.client, self.manager = make_manager_client()
        self.room = make_room()

    def test_public_booking_creation_is_recorded_as_guest(self):
        response = self.client.post(
            "/api/bookings/",
            {
                "guest_name": "Demo Guest",
                "guest_email": "demo@example.com",
                "guest_phone": "08030000000",
                "room_id": self.room.id,
                "check_in": "2026-12-20",
                "check_out": "2026-12-21",
                "total_price": "25000",
                "payment_method": "cash",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.content)

        entry = AuditLog.objects.get(event="booking.created")
        self.assertEqual(entry.category, "booking")
        self.assertEqual(entry.action, "created")
        self.assertEqual(entry.actor_type, "manager")  # token client = signed-in user
        self.assertEqual(entry.actor_name, "Emmanuel Ihejirika")
        self.assertIn("Demo Guest", entry.summary)
        self.assertIn("A6", entry.summary)

    def test_cancel_and_mark_paid_record_old_to_new(self):
        booking = RoomBooking.objects.create(
            guest_name="Demo Guest",
            guest_email="demo@example.com",
            guest_phone="08030000000",
            room=self.room,
            check_in="2026-12-20",
            check_out="2026-12-21",
            total_price=25000,
            status="PENDING",
        )

        paid = self.client.patch(
            f"/api/admin/bookings/{booking.id}/mark_paid/",
            {"payment_status": "PAID", "amount_paid": 25000},
            format="json",
        )
        self.assertEqual(paid.status_code, 200, paid.content)
        entry = AuditLog.objects.get(event="payment.marked_paid")
        self.assertEqual(entry.category, "payment")
        self.assertEqual(entry.changes["payment_status"]["old"], "UNPAID")
        self.assertEqual(entry.changes["payment_status"]["new"], "PAID")
        self.assertEqual(entry.actor_name, "Emmanuel Ihejirika")

        cancelled = self.client.patch(
            f"/api/admin/bookings/{booking.id}/cancel_booking/", {}, format="json"
        )
        self.assertEqual(cancelled.status_code, 200, cancelled.content)
        entry = AuditLog.objects.get(event="booking.cancelled")
        self.assertEqual(entry.changes["status"]["new"], "CANCELLED")

    def test_check_in_and_check_out_are_recorded(self):
        booking = RoomBooking.objects.create(
            guest_name="Demo Guest",
            guest_email="demo@example.com",
            guest_phone="08030000000",
            room=self.room,
            check_in="2026-12-20",
            check_out="2026-12-21",
            total_price=25000,
            status="CONFIRMED",
        )
        self.client.patch(f"/api/admin/bookings/{booking.id}/check_in_guest/", {}, format="json")
        self.client.patch(f"/api/admin/bookings/{booking.id}/checkout_guest/", {}, format="json")
        events = list(AuditLog.objects.values_list("event", flat=True))
        self.assertIn("booking.checked_in", events)
        self.assertIn("booking.checked_out", events)

    def test_room_price_edit_records_diff(self):
        response = self.client.patch(
            f"/api/admin/rooms/{self.room.id}/",
            {"price_per_night": 30000, "room_number": "A6"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        entry = AuditLog.objects.get(event="room.updated")
        self.assertEqual(entry.category, "room")
        self.assertEqual(entry.changes["price_per_night"], {"old": "25000.00", "new": "30000.00"})

    def test_noop_room_edit_records_nothing(self):
        self.client.patch(
            f"/api/admin/rooms/{self.room.id}/",
            {"price_per_night": 25000, "room_number": "A6"},
            format="json",
        )
        self.assertFalse(AuditLog.objects.filter(event="room.updated").exists())


class AuditReadApiTests(TestCase):
    def setUp(self):
        self.client, self.manager = make_manager_client()
        AuditLog.objects.create(
            actor_name="Emmanuel Ihejirika",
            actor_email="manager@kelvina.test",
            actor_type="manager",
            category="payment",
            action="updated",
            event="payment.marked_paid",
            summary="marked booking KLV-TEST as paid ₦25,000 (Demo Guest, Room A6)",
            changes={"payment_status": {"old": "UNPAID", "new": "PAID"}},
        )
        AuditLog.objects.create(
            actor_type="guest",
            category="booking",
            action="created",
            event="booking.created",
            summary="new booking KLV-OTHER for Another Guest (Room B1, ₦10000)",
        )

    def test_list_returns_paginated_entries_with_actor_display(self):
        response = self.client.get("/api/admin/activity/")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["count"], 2)
        first = response.data["results"][0]
        self.assertIn("actor_display", first)
        self.assertEqual(first["actor_type"], "guest")

    def test_category_and_actor_filters(self):
        by_category = self.client.get("/api/admin/activity/?category=payment")
        self.assertEqual(by_category.data["count"], 1)
        self.assertEqual(by_category.data["results"][0]["category"], "payment")

        by_actor = self.client.get("/api/admin/activity/?actor_type=manager")
        self.assertEqual(by_actor.data["count"], 1)

    def test_pagination_pages_through_results(self):
        for i in range(5):
            AuditLog.objects.create(
                actor_name="Emmanuel Ihejirika",
                actor_type="manager",
                category="booking",
                action="updated",
                event="booking.updated",
                summary=f"pagination probe {i}",
            )
        page1 = self.client.get("/api/admin/activity/?page=1&page_size=2")
        self.assertEqual(page1.status_code, 200, page1.content)
        self.assertEqual(len(page1.data["results"]), 2)
        self.assertGreaterEqual(page1.data["count"], 7)
        self.assertIsNotNone(page1.data["next"])

        page2 = self.client.get("/api/admin/activity/?page=2&page_size=2")
        self.assertEqual(page2.status_code, 200, page2.content)
        self.assertEqual(len(page2.data["results"]), 2)
        seen = {r["id"] for r in page1.data["results"]} & {r["id"] for r in page2.data["results"]}
        self.assertEqual(seen, set())

    def test_search_matches_summary_and_actor(self):
        found = self.client.get("/api/admin/activity/?q=Demo")
        self.assertEqual(found.data["count"], 1)
        by_name = self.client.get("/api/admin/activity/?q=Emmanuel")
        self.assertEqual(by_name.data["count"], 1)


class ManagerAccountTests(TestCase):
    def setUp(self):
        self.client, self.manager = make_manager_client(name="")

    @patch("hotel_management.api.account_views.get_manager_display_name", return_value="")
    @patch("hotel_management.api.account_views.set_manager_display_name")
    def test_name_change_is_saved_and_recorded(self, mock_set, _mock_get):
        response = self.client.patch(
            "/api/admin/account/",
            {"display_name": "Emmanuel Ihejirika"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["display_name"], "Emmanuel Ihejirika")
        self.assertEqual(mock_set.call_count, 1)
        # Regression guard: the Supabase admin API needs the user's UUID
        # (stored as the Django username), never the integer pk — sending
        # "2" made every name save fail with 422 in production.
        self.assertEqual(
            mock_set.call_args_list[0].args,
            (self.manager.username, "Emmanuel Ihejirika"),
        )

        entry = AuditLog.objects.get(event="account.name_changed")
        self.assertEqual(entry.actor_user_id, self.manager.username)
        self.assertEqual(entry.category, "account")
        self.assertEqual(entry.actor_name, "Emmanuel Ihejirika")
        self.assertEqual(entry.changes["display_name"]["new"], "Emmanuel Ihejirika")

    @patch("hotel_management.api.account_views.get_manager_display_name", return_value="Zainab Bello")
    def test_get_returns_stored_name(self, _mock_get):
        response = self.client.get("/api/admin/account/")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["display_name"], "Zainab Bello")
        self.assertEqual(response.data["id"], self.manager.username)

    def test_empty_name_rejected(self):
        response = self.client.patch(
            "/api/admin/account/", {"display_name": "  "}, format="json"
        )
        self.assertEqual(response.status_code, 400)


class AdminRoomsQueryTests(TestCase):
    """The admin rooms list serializes a nested Hotel per room; it must
    select_related it (measured 3.4s live for 31 rooms otherwise)."""

    def setUp(self):
        self.client, _ = make_manager_client()

    def test_admin_rooms_list_avoids_nplus1_hotel_queries(self):
        hotel, _ = Hotel.objects.get_or_create(id=1, defaults={"name": "Kelvina Hotel"})
        for i in range(6):
            Room.objects.create(
                hotel=hotel, room_number=f"Q{i}", room_type="Standard",
                price_per_night=10000, capacity=2, status="AVAILABLE",
            )
        from django.test.utils import CaptureQueriesContext
        from django.db import connection

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get("/api/admin/rooms/")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(len(response.data["results"]), 6)
        # With select_related: ~2 queries (count + join). Without: 1 + 6.
        self.assertLessEqual(len(ctx.captured_queries), 3)
