from django.urls import path, include
from rest_framework.routers import DefaultRouter
from hotel_management.rooms.admin_views import AdminRoomViewSet, AdminHotelViewSet
from hotel_management.bookings.admin_views import AdminBookingViewSet
from hotel_management.api.audit_views import AuditLogViewSet
from hotel_management.api.account_views import ManagerAccountView


# Admin router for manager endpoints
admin_router = DefaultRouter()
admin_router.register(r'rooms', AdminRoomViewSet, basename='admin-room')
admin_router.register(r'hotel', AdminHotelViewSet, basename='admin-hotel')
admin_router.register(r'bookings', AdminBookingViewSet, basename='admin-booking')
admin_router.register(r'activity', AuditLogViewSet, basename='admin-activity')

urlpatterns = [
    path('account/', ManagerAccountView.as_view(), name='admin-account'),
    path('', include(admin_router.urls)),
]
