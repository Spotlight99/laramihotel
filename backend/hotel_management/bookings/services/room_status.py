"""Keep a room's display status in step with its bookings.

Availability is decided by date overlap (see ``availability.py``), so the
status flag is purely informational: MAINTENANCE (set by staff, takes the room
out of sale) plus a derived AVAILABLE / RESERVED / OCCUPIED label. Keeping it
accurate stops the admin portal from showing a room as "Reserved" long after
its booking was cancelled.
"""

ACTIVE_STATUSES = ("PENDING", "CONFIRMED", "CHECKED_IN")


def sync_room_status(room):
    """Recompute ``room.status`` from its bookings and save it.

    A room under MAINTENANCE is never changed. Returns the new status.
    """
    if room.status == "MAINTENANCE":
        return room.status

    active = room.bookings.filter(status__in=ACTIVE_STATUSES)

    if active.filter(status="CHECKED_IN").exists():
        new_status = "OCCUPIED"
    elif active.exists():
        new_status = "RESERVED"
    else:
        new_status = "AVAILABLE"

    if room.status != new_status:
        room.status = new_status
        room.save(update_fields=["status"])

    return new_status
