"""Per-manager display names, stored in Supabase user_metadata.

Accounts live in Supabase Auth; the backend verifies the JWT but has no
table of its own. The display name a manager sets in Account Settings is
written to their own user_metadata.display_name (via the service-role
admin API) and read back from the verified token claims, so history rows
and the UI can show "Emmanuel Ihejirika" instead of a raw email.
"""

import logging

from django.conf import settings

logger = logging.getLogger(__name__)

DISPLAY_NAME_CLAIM = "display_name"


def _service_client():
    """Supabase admin client (service role), or None when unconfigured."""
    from supabase import create_client

    url = getattr(settings, "SUPABASE_URL", "") or ""
    key = getattr(settings, "SUPABASE_SERVICE_KEY", "") or ""
    if not url or not key:
        return None
    return create_client(url, key)


def get_manager_display_name(user_id):
    """Current display name for a manager account, or "" when unset."""
    if not user_id:
        return ""
    try:
        client = _service_client()
        if client is None:
            return ""
        data = client.auth.admin.get_user_by_id(str(user_id)).user
        return ((data.user_metadata or {}).get(DISPLAY_NAME_CLAIM) or "").strip()
    except Exception:  # pragma: no cover - defensive
        logger.exception("Failed to fetch display name for user %s", user_id)
        return ""


def set_manager_display_name(user_id, display_name):
    """Persist a manager's display name in their Supabase user_metadata."""
    client = _service_client()
    if client is None:
        raise RuntimeError("Supabase admin client is not configured")
    client.auth.admin.update_user_by_id(
        str(user_id), {"user_metadata": {"display_name": display_name}}
    )
