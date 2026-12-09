from rest_framework import serializers
from .models import Hotel, Room
import json

# Default fallback images, one curated photo per room type. These are only a
# stop-gap until real photos arrive; each type gets a distinct, calm interior
# so a list of rooms reads like one coherent hotel rather than a stock collage.
DEFAULT_IMAGES = {
    'STANDARD': 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=1200&q=80&auto=format&fit=crop',
    'DELUXE': 'https://images.unsplash.com/photo-1590490360182-c33d57733427?w=1200&q=80&auto=format&fit=crop',
    'EXECUTIVE': 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200&q=80&auto=format&fit=crop',
    'SUITE': 'https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=1200&q=80&auto=format&fit=crop',
    'STUDIO': 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=1200&q=80&auto=format&fit=crop',
}

# This hotel sells every room as "STANDARD", so the type fallback above would
# paint all 29 of them with one photo and the list would read as a duplicate
# grid. Price is the real distinction here, so a standard room without a photo
# falls back to a photo for its price band instead. Highest band first.
PRICE_TIER_IMAGES = [
    (18000, 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=1200&q=80&auto=format&fit=crop'),
    (12500, 'https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=1200&q=80&auto=format&fit=crop'),
    (9000, 'https://images.unsplash.com/photo-1631049552057-403cdb8f0658?w=1200&q=80&auto=format&fit=crop'),
    (0, 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1200&q=80&auto=format&fit=crop'),
]


def _fallback_image(room):
    """A distinct, stable placeholder for a room that has no photo of its own."""
    if room.room_type and room.room_type != 'STANDARD':
        return DEFAULT_IMAGES.get(room.room_type, DEFAULT_IMAGES['STANDARD'])
    try:
        price = float(room.price_per_night or 0)
    except (TypeError, ValueError):
        price = 0
    for floor, url in PRICE_TIER_IMAGES:
        if price >= floor:
            return url
    return DEFAULT_IMAGES['STANDARD']


class HotelSerializer(serializers.ModelSerializer):
    class Meta:
        model = Hotel
        fields = [
            'id', 'name', 'address', 'phone', 'email', 'manager_whatsapp',
            'description', 'star_rating', 'property_type', 'website',
            'country', 'payment_template', 'brand_color',
        ]

class RoomSerializer(serializers.ModelSerializer):
    class Meta:
        model = Room
        fields = [
            'id', 'room_number', 'room_type', 'price_per_night',
            'half_day_price', 'short_rest_price', 'is_active',
            'status', 'capacity', 'amenities', 'description',
            'image_url', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
    
    def to_representation(self, instance):
        """Convert amenities to array and provide image URL with fallback on read"""
        data = super().to_representation(instance)
        
        # Convert amenities string to array for frontend compatibility
        if instance.amenities:
            amenities_str = instance.amenities.strip()
            # Try to parse as JSON if it looks like JSON
            if amenities_str.startswith('['):
                try:
                    data['amenities'] = json.loads(amenities_str)
                except (json.JSONDecodeError, ValueError):
                    data['amenities'] = [a.strip() for a in amenities_str.split(',') if a.strip()]
            else:
                # Split by comma and clean up
                data['amenities'] = [a.strip() for a in amenities_str.split(',') if a.strip()]
        else:
            data['amenities'] = []
        
        # Provide image URL with a fallback when the room has no photo
        if not instance.image_url:
            data['image_url'] = _fallback_image(instance)
        
        return data

class RoomDetailSerializer(serializers.ModelSerializer):
    hotel = HotelSerializer(read_only=True)
    
    class Meta:
        model = Room
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at', 'hotel']
    
    def to_representation(self, instance):
        """Convert amenities to array and provide image URL with fallback on read"""
        data = super().to_representation(instance)
        
        # Convert amenities string to array for frontend compatibility
        if instance.amenities:
            amenities_str = instance.amenities.strip()
            # Try to parse as JSON if it looks like JSON
            if amenities_str.startswith('['):
                try:
                    data['amenities'] = json.loads(amenities_str)
                except (json.JSONDecodeError, ValueError):
                    data['amenities'] = [a.strip() for a in amenities_str.split(',') if a.strip()]
            else:
                # Split by comma and clean up
                data['amenities'] = [a.strip() for a in amenities_str.split(',') if a.strip()]
        else:
            data['amenities'] = []
        
        # Provide image URL with a fallback when the room has no photo
        if not instance.image_url:
            data['image_url'] = _fallback_image(instance)
        
        return data
