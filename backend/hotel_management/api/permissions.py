from django.db import connection
from rest_framework.permissions import BasePermission

MANAGER_ROLES = {"manager", "admin"}


def user_is_manager(user) -> bool:
    """Return True when the authenticated user has a manager/admin role.

    Roles are stored in Supabase's ``public.user_roles`` table keyed by the
    Supabase user id (which we keep as the Django ``username``). Fails closed.
    """
    if not user or not getattr(user, "is_authenticated", False):
        return False
    supabase_id = getattr(user, "username", None)
    if not supabase_id:
        return False
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT role FROM public.user_roles WHERE user_id = %s",
                [supabase_id],
            )
            row = cursor.fetchone()
    except Exception:
        return False
    return bool(row) and str(row[0]).lower() in MANAGER_ROLES


def user_display_name(user) -> str:
    """Human name for audit rows and the UI: the manager's chosen display
    name (set in Account Settings, carried on the authenticated user),
    falling back to their email — never an opaque user id."""
    if not user:
        return ""
    name = (getattr(user, "display_name", "") or "").strip()
    if not name:
        metadata = getattr(user, "user_metadata", None) or {}
        name = (
            (metadata.get("display_name") or "").strip()
            or (metadata.get("full_name") or "").strip()
            or (metadata.get("name") or "").strip()
        )
    return name or (getattr(user, "email", "") or "")


class IsManager(BasePermission):
    """Allows access only to authenticated managers/admins."""

    message = "Manager privileges required."

    def has_permission(self, request, view):
        return user_is_manager(request.user)
