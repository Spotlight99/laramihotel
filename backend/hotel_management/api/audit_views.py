"""Read-only manager history: the full activity log (bank-history style).

Managers can page through every recorded change, filter by category,
actor type and search text, and jump to a date range — the complete
history, not just the dashboard's latest few.
"""

from django.db.models import Q
from rest_framework import serializers, viewsets
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated

from .models import AuditLog
from .permissions import IsManager


class AuditLogSerializer(serializers.ModelSerializer):
    actor_display = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor_user_id",
            "actor_name",
            "actor_email",
            "actor_type",
            "category",
            "action",
            "event",
            "object_type",
            "object_id",
            "summary",
            "changes",
            "created_at",
            "actor_display",
        ]
        read_only_fields = fields

    def get_actor_display(self, obj):
        """Name shown in the UI: chosen manager name, else email, else role."""
        if obj.actor_name:
            return obj.actor_name
        if obj.actor_email:
            return obj.actor_email
        return {
            AuditLog.ACTOR_MANAGER: "Manager",
            AuditLog.ACTOR_GUEST: "Guest",
            AuditLog.ACTOR_SYSTEM: "System",
        }.get(obj.actor_type, "System")


class AuditLogPagination(PageNumberPagination):
    """Honour ?page_size= so the history UI can page 25 at a time."""
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    """Full history with category / actor / search / date filters."""

    serializer_class = AuditLogSerializer
    pagination_class = AuditLogPagination
    permission_classes = [IsAuthenticated, IsManager]

    def get_queryset(self):
        qs = AuditLog.objects.all()
        params = self.request.query_params

        category = params.get("category")
        if category:
            qs = qs.filter(category=category)

        actor_type = params.get("actor_type")
        if actor_type:
            qs = qs.filter(actor_type=actor_type)

        actor = params.get("actor")
        if actor:
            qs = qs.filter(
                Q(actor_name__icontains=actor)
                | Q(actor_email__icontains=actor)
                | Q(actor_user_id=actor)
            )

        query = params.get("q") or params.get("search")
        if query:
            qs = qs.filter(
                Q(summary__icontains=query)
                | Q(event__icontains=query)
                | Q(object_id__icontains=query)
                | Q(actor_name__icontains=query)
                | Q(actor_email__icontains=query)
            )

        date_from = params.get("date_from") or params.get("from")
        if date_from:
            qs = qs.filter(created_at__date__gte=date_from)

        date_to = params.get("date_to") or params.get("to")
        if date_to:
            qs = qs.filter(created_at__date__lte=date_to)

        return qs
