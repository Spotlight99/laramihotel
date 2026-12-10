from rest_framework import viewsets, status, filters
from rest_framework.pagination import PageNumberPagination


class RoomCataloguePagination(PageNumberPagination):
    # The public rooms list is one small catalogue (29 rooms): let the
    # frontend fetch it in a single request instead of two sequential pages.
    page_size = 100
    page_size_query_param = 'page_size'
    max_page_size = 100
from rest_framework.decorators import action, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from datetime import datetime, timedelta
from .models import Room, Hotel
from .serializers import RoomSerializer, RoomDetailSerializer, HotelSerializer
from hotel_management.bookings.services.availability import is_room_available

from rest_framework.decorators import api_view

@api_view(["GET"])
@permission_classes([AllowAny])
def debug_rooms(request):
    try:
        rooms = Room.objects.count()
        hotels = Hotel.objects.count()

        return Response({
            "status": "success",
            "rooms": rooms,
            "hotels": hotels,
        })

    except Exception as e:
        return Response({
            "status": "error",
            "error": str(e)
        })
class RoomViewSet(viewsets.ReadOnlyModelViewSet):
    """Public, read-only room catalogue.

    Writes (create/update/delete) are only exposed through the manager-only
    endpoints in ``hotel_management.rooms.admin_views``.
    """

    queryset = Room.objects.filter(is_active=True)
    serializer_class = RoomSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ['room_number', 'room_type']
    ordering_fields = ['price_per_night', 'room_type']
    permission_classes = [AllowAny]
    pagination_class = RoomCataloguePagination

    @action(detail=False, methods=['get'], permission_classes=[AllowAny])
    def available(self, request):
        """Get available rooms for specific dates"""
        check_in = request.query_params.get('check_in')
        check_out = request.query_params.get('check_out')
        room_type = request.query_params.get('room_type')
        
        try:
            check_in_date = datetime.strptime(check_in, '%Y-%m-%d') if check_in else datetime.now()
            check_out_date = datetime.strptime(check_out, '%Y-%m-%d') if check_out else datetime.now() + timedelta(days=1)
        except ValueError:
            return Response({'error': 'Invalid date format. Use YYYY-MM-DD'}, status=status.HTTP_400_BAD_REQUEST)
        
        # Availability is decided by date overlap with active bookings, not by
        # the manual status flag. A room is only taken out of sale when it is
        # explicitly under maintenance; RESERVED/OCCUPIED are transient labels
        # and must never hide a room from every future date.
        rooms = Room.objects.filter(is_active=True).exclude(status='MAINTENANCE')
        
        if room_type:
            rooms = rooms.filter(room_type=room_type)
        
        # Filter out rooms with conflicting bookings
        available_rooms = []
        for room in rooms:
            if is_room_available(room, check_in_date, check_out_date):
                available_rooms.append(room.id)

        rooms = rooms.filter(id__in=available_rooms)
        
        serializer = RoomDetailSerializer(rooms, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'], permission_classes=[AllowAny])
    def hotel_info(self, request):
        """Get hotel information"""
        hotel = Hotel.objects.first()
        if not hotel:
            return Response({'error': 'Hotel not configured'}, status=status.HTTP_404_NOT_FOUND)
        serializer = HotelSerializer(hotel)
        return Response(serializer.data)

class HotelViewSet(viewsets.ReadOnlyModelViewSet):
    """Public, read-only hotel information.

    Updates go through the manager-only ``AdminHotelViewSet``.
    """

    queryset = Hotel.objects.all()
    serializer_class = HotelSerializer
    permission_classes = [AllowAny]
