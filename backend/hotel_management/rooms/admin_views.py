from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from supabase import create_client
from django.conf import settings
from django.urls import reverse
from .models import Room, Hotel
from .serializers import RoomSerializer, RoomDetailSerializer, HotelSerializer
from ..api.authentication import SupabaseAuthentication
from ..api.permissions import IsManager
from ..api.audit import record_audit, diff_changes
from uuid import uuid4
from rest_framework.pagination import PageNumberPagination


class AdminListPagination(PageNumberPagination):
    # One-request admin list (see bookings admin_views for rationale).
    page_size = 100
    page_size_query_param = 'page_size'
    max_page_size = 200

import os


class AdminRoomViewSet(viewsets.ModelViewSet):
    """
    Admin endpoints for room management.
    Requires Supabase authentication.
    """
    # RoomDetailSerializer nests the full Hotel on every room — without
    # select_related that is one extra DB round-trip PER ROOM (31 rooms
    # against remote Supabase = the measured ~3.5s admin rooms list).
    queryset = Room.objects.select_related('hotel').only(
        'id', 'hotel_id', 'room_number', 'room_type', 'price_per_night',
        'half_day_price', 'short_rest_price', 'is_active', 'status',
        'capacity', 'amenities', 'description', 'image_url',
        'created_at', 'updated_at',
    )
    serializer_class = RoomDetailSerializer
    authentication_classes = [SupabaseAuthentication]
    permission_classes = [IsAuthenticated, IsManager]
    parser_classes = (JSONParser, MultiPartParser, FormParser)
    pagination_class = AdminListPagination
    
    def update(self, request, *args, **kwargs):
        room = self.get_object()
        fields = ('room_number', 'room_type', 'price_per_night', 'half_day_price',
                  'short_rest_price', 'is_active', 'status', 'capacity',
                  'amenities', 'description')
        before = {f: getattr(room, f, None) for f in fields}
        response = super().update(request, *args, **kwargs)
        if response.status_code in (200, 201):
            # The serializer's update() returns a fresh instance; reload so
            # the diff reads the actually-saved values.
            room.refresh_from_db(fields=list(fields))
            changes = diff_changes(room, list(fields), before=before)
            if changes:
                record_audit(
                    request.user, category='room', action='updated',
                    event='room.updated',
                    summary=f'updated Room {room.room_number}',
                    object_type='Room', object_id=room.id, changes=changes,
                )
        return response

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        room = self.get_object()
        record_audit(
            request.user, category='room', action='deleted',
            event='room.deleted',
            summary=f'deleted Room {room.room_number}',
            object_type='Room', object_id=room.id,
        )
        return super().destroy(request, *args, **kwargs)

    def get_serializer_class(self):
        """Use detail serializer for all operations"""
        return RoomDetailSerializer
    
    def perform_create(self, serializer):
        """Automatically assign hotel when creating room"""
        # Get or create default hotel
        hotel, _ = Hotel.objects.get_or_create(
            id=1,
            defaults={
                'name': 'Kelvina Hotel',
                'address': 'No 10 Chief Chung Street, Aleto Eleme, Rivers State',
                'phone': '',
                'email': '',
                'manager_whatsapp': ''
            }
        )
        room = serializer.save(hotel=hotel)
        record_audit(
            self.request.user, category='room', action='created',
            event='room.created',
            summary=(f'added Room {room.room_number} '
                     f'({room.room_type}, ₦{room.price_per_night}/night)'),
            object_type='Room', object_id=room.id,
        )
    
    @action(detail=False, methods=['post'])
    def upload_image(self, request):
        """Upload room image"""
        if 'image' not in request.FILES:
            return Response(
                {'error': 'No image provided'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Storage writes require the service-role key: the anon key is blocked
        # by row-level security on the bucket (403). Fail clearly instead of
        # silently falling back to the anon key, which can never upload.
        if not settings.SUPABASE_URL or not settings.SUPABASE_SERVICE_KEY:
            return Response(
                {'error': 'Image storage is not configured on the server.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        try:
            image_file = request.FILES['image']

            # Validate file size (max 20MB)
            MAX_FILE_SIZE = 20 * 1024 * 1024  # 20MB
            if image_file.size > MAX_FILE_SIZE:
                size_mb = image_file.size / (1024 * 1024)
                return Response(
                    {'error': f'Image is too large ({size_mb:.1f}MB). Maximum allowed is 20MB.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            allowed_types = {'image/jpeg', 'image/png', 'image/webp'}
            if image_file.content_type not in allowed_types:
                return Response(
                    {'error': 'Only JPEG, PNG or WebP images are allowed.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Generate unique filename
            file_ext = os.path.splitext(image_file.name)[1].lower() or '.jpg'
            filename = f"{uuid4()}{file_ext}"

            supabase = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_KEY)
            bucket = settings.SUPABASE_STORAGE_BUCKET

            image_file.seek(0)
            file_bytes = image_file.read()

            # storage3 2.x serialises file_options straight into HTTP headers, so
            # `upsert` must be a string — a bool raises "Header value must be
            # str or bytes". Filenames are unique UUIDs, so upsert is moot.
            supabase.storage.from_(bucket).upload(
                filename,
                file_bytes,
                {'content-type': image_file.content_type, 'upsert': 'true'},
            )

            file_url = supabase.storage.from_(bucket).get_public_url(filename)

            return Response({
                'url': file_url,
                'filename': filename,
                'message': 'Image uploaded successfully'
            }, status=status.HTTP_201_CREATED)

        except Exception as e:
            return Response(
                {'error': f'Upload failed: {str(e)}'},
                status=status.HTTP_400_BAD_REQUEST
            )
    
    @action(detail=True, methods=['patch'])
    def update_amenities(self, request, pk=None):
        """Update room amenities"""
        try:
            room = self.get_object()
            amenities = request.data.get('amenities', [])
            
            old_amenities = room.amenities
            # Convert list to comma-separated string
            if isinstance(amenities, list):
                room.amenities = ', '.join(amenities)
            else:
                room.amenities = amenities
            room.save()
            record_audit(
                request.user, category='room', action='updated',
                event='room.amenities_updated',
                summary=f'updated amenities for Room {room.room_number}',
                object_type='Room', object_id=room.id,
                changes={'amenities': {'old': old_amenities, 'new': room.amenities}},
            )

            return Response(
                RoomDetailSerializer(room).data,
                status=status.HTTP_200_OK
            )
        except Room.DoesNotExist:
            return Response(
                {'error': 'Room not found'},
                status=status.HTTP_404_NOT_FOUND
            )


class AdminHotelViewSet(viewsets.ViewSet):
    """
    Admin endpoints for hotel information management.
    Requires Supabase authentication.
    """
    authentication_classes = [SupabaseAuthentication]
    permission_classes = [IsAuthenticated, IsManager]
    parser_classes = (JSONParser,)
    
    def list(self, request):
        """Get hotel information"""
        hotel = Hotel.objects.first()
        if not hotel:
            return Response(
                {'error': 'Hotel not configured'},
                status=status.HTTP_404_NOT_FOUND
            )
        serializer = HotelSerializer(hotel)
        return Response(serializer.data)
    @action(detail=False, methods=['patch'])
    def update_info(self, request):
        """Update hotel information"""
        try:
            hotel = Hotel.objects.first()
            if not hotel:
                hotel = Hotel.objects.create(
                    name=request.data.get('name', 'Kelvina Hotel'),
                    address=request.data.get('address', ''),
                    phone=request.data.get('phone', ''),
                    email=request.data.get('email', ''),
                    manager_whatsapp=request.data.get('manager_whatsapp', '')
                )

            updatable = [
                'name', 'address', 'phone', 'email', 'manager_whatsapp',
                'description', 'star_rating', 'property_type', 'website',
                'country', 'payment_template', 'brand_color',
            ]
            before_hotel = {f: getattr(hotel, f, None) for f in updatable}
            for field in updatable:
                if field in request.data:
                    setattr(hotel, field, request.data.get(field))
            hotel.save()
            changes = diff_changes(hotel, updatable, before=before_hotel)
            if changes:
                record_audit(
                    request.user, category='hotel', action='updated',
                    event='hotel.updated',
                    summary=f'updated the hotel profile ({hotel.name})',
                    object_type='Hotel', object_id=hotel.id, changes=changes,
                )

            return Response(
                HotelSerializer(hotel).data,
                status=status.HTTP_200_OK
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )
