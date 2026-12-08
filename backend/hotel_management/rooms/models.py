from django.db import models

# Categories only. Prices live on each room (price_per_night / half_day_price /
# short_rest_price) because the rate card prices rooms individually.
ROOM_TYPES = [
    ('STANDARD', 'Standard Room'),
    ('DELUXE', 'Deluxe Room'),
    ('EXECUTIVE', 'Executive Room'),
    ('SUITE', 'Suite'),
    ('STUDIO', 'Studio'),
]

ROOM_STATUS = [
    ('AVAILABLE', 'Available'),
    ('OCCUPIED', 'Occupied'),
    ('MAINTENANCE', 'Maintenance'),
    ('RESERVED', 'Reserved'),
]

PROPERTY_TYPES = [
    ('Hotel', 'Hotel'),
    ('Boutique Hotel', 'Boutique Hotel'),
    ('Resort', 'Resort'),
    ('Guest House', 'Guest House'),
    ('Motel', 'Motel'),
]


class Hotel(models.Model):
    name = models.CharField(max_length=255, default='Kelvina Hotel')
    address = models.TextField(default='No 10 Chief Chung Street, Aleto Eleme, Rivers State')
    phone = models.CharField(max_length=20)
    email = models.EmailField()
    manager_whatsapp = models.CharField(max_length=20)
    description = models.TextField(blank=True, default='')
    star_rating = models.PositiveSmallIntegerField(default=4)
    property_type = models.CharField(
        max_length=20, choices=PROPERTY_TYPES, default='Hotel')
    website = models.CharField(max_length=255, blank=True, default='')
    country = models.CharField(max_length=100, blank=True, default='Nigeria')
    payment_template = models.TextField(
        blank=True,
        default='Hello! Please use this link to complete your booking payment: {payment_link}')
    brand_color = models.CharField(max_length=9, blank=True, default='#C8A96A')

    class Meta:
        verbose_name_plural = "Hotels"
    
    def __str__(self):
        return self.name

class Room(models.Model):
    hotel = models.ForeignKey(Hotel, on_delete=models.CASCADE, related_name='rooms')
    room_number = models.CharField(max_length=10, unique=True)
    room_type = models.CharField(max_length=20, choices=ROOM_TYPES, default='STANDARD')
    # Full-day (overnight) rate. This is the headline price on the site.
    price_per_night = models.DecimalField(max_digits=10, decimal_places=2)
    # Optional shorter stays. Half day is a 4-hour stay; short rest is the
    # reduced rate offered by a handful of rooms. Both are flat prices for a
    # single day, not per-night rates.
    half_day_price = models.DecimalField(
        max_digits=10, decimal_places=2, blank=True, null=True)
    short_rest_price = models.DecimalField(
        max_digits=10, decimal_places=2, blank=True, null=True)
    status = models.CharField(max_length=20, choices=ROOM_STATUS, default='AVAILABLE')
    # Rooms removed from sale keep their booking history but disappear from the
    # guest site and from availability.
    is_active = models.BooleanField(default=True)
    capacity = models.IntegerField(default=2)
    amenities = models.TextField(blank=True, null=True)
    description = models.TextField(blank=True, null=True)
    image_url = models.URLField(blank=True, null=True, default=None)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['room_number']
    
    def __str__(self):
        return f"Room {self.room_number} - {self.get_room_type_display()}"
