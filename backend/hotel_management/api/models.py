from django.db import models


class AuditLog(models.Model):
    """Append-only history of notable changes (bank-history style).

    Every row says who did what, to which record, when — including the
    human-readable old → new values so the history stays understandable
    even if the underlying record is later edited or deleted.

    `actor_name` is a snapshot of the display name at the time of the
    action, so renaming an account never rewrites past history.
    """

    # Category axes, mirroring the filters on the history page.
    CATEGORY_BOOKING = "booking"
    CATEGORY_PAYMENT = "payment"
    CATEGORY_ROOM = "room"
    CATEGORY_HOTEL = "hotel"
    CATEGORY_ACCOUNT = "account"
    CATEGORY_CHOICES = [
        (CATEGORY_BOOKING, "Booking"),
        (CATEGORY_PAYMENT, "Payment"),
        (CATEGORY_ROOM, "Room"),
        (CATEGORY_HOTEL, "Hotel profile"),
        (CATEGORY_ACCOUNT, "Account"),
    ]

    ACTION_CREATED = "created"
    ACTION_UPDATED = "updated"
    ACTION_DELETED = "deleted"
    ACTION_CHOICES = [
        (ACTION_CREATED, "Created"),
        (ACTION_UPDATED, "Updated"),
        (ACTION_DELETED, "Deleted"),
    ]

    # Who performed the action: the acting manager, the guest who created
    # or cancelled their own booking, or the automated system.
    ACTOR_MANAGER = "manager"
    ACTOR_GUEST = "guest"
    ACTOR_SYSTEM = "system"
    ACTOR_CHOICES = [
        (ACTOR_MANAGER, "Manager"),
        (ACTOR_GUEST, "Guest"),
        (ACTOR_SYSTEM, "System"),
    ]

    # DENormalized identity: the feed must keep showing who/when even if
    # the auth user is later deleted or renamed.
    actor_user_id = models.CharField(max_length=64, blank=True, db_index=True)
    actor_name = models.CharField(max_length=255, blank=True)
    actor_email = models.EmailField(blank=True)
    actor_type = models.CharField(
        max_length=16, choices=ACTOR_CHOICES, default=ACTOR_SYSTEM, db_index=True
    )

    # The domain record that changed.
    category = models.CharField(
        max_length=16, choices=CATEGORY_CHOICES, db_index=True
    )
    action = models.CharField(
        max_length=16, choices=ACTION_CHOICES, db_index=True
    )
    # Specific event, e.g. "booking.created", "booking.status_changed",
    # "payment.marked_paid", "room.updated", "account.name_changed".
    event = models.CharField(max_length=80, db_index=True)
    object_type = models.CharField(max_length=40, blank=True)
    object_id = models.CharField(max_length=64, blank=True, db_index=True)
    # Human-readable subject, e.g. "Booking KLV-… for Demo Guest".
    summary = models.CharField(max_length=500)

    # Field-level old → new values as display strings:
    # {"status": {"old": "PENDING", "new": "CONFIRMED"}, ...}
    changes = models.JSONField(default=dict, blank=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.event}: {self.summary}"
