"""Append-only audit recording for the manager history (activity feed).

Every notable change in bookings, payments, rooms, hotel profile and
accounts is recorded here with who performed it, what changed (old → new)
and when, so the dashboard feed and the full-history page keep working
even if the underlying record is later edited or deleted.
"""

import logging

from .models import AuditLog
from .manager_profiles import supabase_user_id
from .permissions import user_display_name, user_is_manager

logger = logging.getLogger(__name__)

# Never write these fields, even if a view passes them along.
REDACTED_FIELDS = {"password", "token", "secret", "service_key"}


def _display(value):
    """Render a value as a short, JSON-safe display string (or None)."""
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        return "Yes" if value else "No"
    # Decimal / date / datetime → their plain str form.
    return str(value)[:200]


def diff_changes(instance, fields, before=None):
    """Build {"field": {"old": …, "new": …}} for fields whose value changed.

    `before` may supply the pre-change snapshot (from the view); otherwise
    the instance's current attribute values are treated as the new state.
    """
    changes = {}
    for field in fields:
        if field in REDACTED_FIELDS:
            continue
        new_value = getattr(instance, field, None)
        old_value = (before or {}).get(field)
        old_display, new_display = _display(old_value), _display(new_value)
        if old_display != new_display:
            changes[field] = {"old": old_display, "new": new_display}
    return changes


def record_audit(
    actor,
    *,
    category,
    action,
    event,
    summary,
    object_type="",
    object_id="",
    changes=None,
    actor_type=None,
    actor_name=None,
    actor_email=None,
):
    """Persist one audit row. Failures are logged, never raised — a broken
    history must never break the operation being recorded."""
    try:
        if actor_type is None:
            if actor is not None and getattr(actor, "is_authenticated", False):
                actor_type = (
                    AuditLog.ACTOR_MANAGER if user_is_manager(actor)
                    else AuditLog.ACTOR_GUEST
                )
            else:
                actor_type = AuditLog.ACTOR_SYSTEM

        if actor is not None and getattr(actor, "is_authenticated", False):
            resolved_name = actor_name or user_display_name(actor)
            resolved_email = actor_email or (actor.email or "")
            # Store the Supabase UUID (the Django username), matching
            # user_roles lookups — never the local integer pk.
            actor_user_id = supabase_user_id(actor)
            # A JWT issued before the manager set their display name still
            # carries email-only claims, so fall back to the stored
            # Supabase profile name whenever we only have the email.
            if actor_type == AuditLog.ACTOR_MANAGER and (
                not resolved_name or resolved_name == resolved_email
            ):
                from .manager_profiles import get_manager_display_name

                stored_name = get_manager_display_name(actor_user_id)
                if stored_name:
                    resolved_name = stored_name
        else:
            resolved_name = actor_name or ""
            resolved_email = actor_email or ""
            actor_user_id = ""

        safe_changes = {
            field: {"old": _display(delta.get("old")), "new": _display(delta.get("new"))}
            for field, delta in (changes or {}).items()
            if field not in REDACTED_FIELDS
        }

        AuditLog.objects.create(
            actor_user_id=actor_user_id,
            actor_name=resolved_name,
            actor_email=resolved_email,
            actor_type=actor_type,
            category=category,
            action=action,
            event=event,
            object_type=object_type,
            object_id=str(object_id or ""),
            summary=summary[:500],
            changes=safe_changes,
        )
    except Exception:  # pragma: no cover - defensive, never break the request
        logger.exception("Failed to write audit log for event=%s", event)
