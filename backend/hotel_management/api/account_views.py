"""Manager account endpoints: the signed-in manager's own profile.

Account Settings is per-manager — each manager sets the name that shows
in the sidebar, the avatar menu and every history row they produce.
"""

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

import logging

logger = logging.getLogger(__name__)

from .audit import record_audit
from .manager_profiles import (
    get_manager_display_name,
    set_manager_display_name,
    supabase_user_id,
)
from .permissions import user_display_name


class ManagerAccountView(APIView):
    """GET/PATCH the current manager's account settings (display name)."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        supabase_id = supabase_user_id(request.user)
        stored_name = get_manager_display_name(supabase_id) or user_display_name(request.user)
        return Response(
            {
                "id": supabase_id,
                "email": request.user.email or "",
                "display_name": stored_name,
                "name": stored_name,
            }
        )

    def patch(self, request):
        new_name = (request.data.get("display_name") or "").strip()
        if not new_name:
            return Response(
                {"error": "Please enter your name."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(new_name) > 255:
            return Response(
                {"error": "That name is too long — keep it under 255 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        supabase_id = supabase_user_id(request.user)
        old_name = get_manager_display_name(supabase_id) or user_display_name(request.user)
        if new_name == old_name:
            return Response(
                {
                    "id": supabase_id,
                    "email": request.user.email or "",
                    "display_name": new_name,
                    "name": new_name,
                }
            )

        try:
            set_manager_display_name(supabase_id, new_name)
        except Exception as exc:
            logger.warning("Failed to save display name for user %s: %s", supabase_id, exc)
            return Response(
                {"error": "Could not save your name. Please try again."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        # Future actions carry the new name. Past rows keep the name they
        # were recorded with (the snapshot never rewrites history), but
        # this change itself is recorded under the new name.
        request.user.display_name = new_name
        record_audit(
            request.user,
            category="account",
            action="updated",
            event="account.name_changed",
            summary=(
                f"{new_name} changed their account name"
                + (f" from {old_name}" if old_name and old_name != request.user.email else "")
            ),
            object_type="User",
            object_id=supabase_id,
            changes={"display_name": {"old": old_name or None, "new": new_name}},
        )

        return Response(
            {
                "id": supabase_id,
                "email": request.user.email or "",
                "display_name": new_name,
                "name": new_name,
            }
        )
