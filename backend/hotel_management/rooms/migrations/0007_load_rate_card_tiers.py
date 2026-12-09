from decimal import Decimal

from django.db import migrations

# Tier prices transcribed from the Kelvina rate card (photo, 2026-12-08).
# The card prices each room three ways:
#   full day   -> price_per_night (already loaded for all 29 rooms)
#   half day   -> the "No half day" column, which is the 4-hour rate
#   short rest -> same column for the seven SHORT REST rooms
#
# Emmanuel confirmed both mappings: the ₦13,000 on K9 (which sits in the
# "No half day" column) is the half-day/4-hour price, and the short-rest
# rooms use that same column value as their short-rest price.
#
# Only rooms that offer a tier get one. A room with no half-day/short-rest
# price keeps NULL, so the site never offers a rate the hotel does not sell.
# Keyed by room_number, which is unique.

HALF_DAY = {
    "K9": 13000,
    "H2": 10000,
    "K5": 9000,
    "K4": 9000,
    "K6": 9000,
    "K7": 9000,
    "K8": 9000,
    "K1": 8000,
    "K3": 8000,
    "i5": 7500,
    "i2": 8500,
    "i1": 7500,
    "I3": 7000,
    "E3": 7000,
    "E4": 7000,
    "A6": 4000,
    "D2": 4000,
    "D3": 3500,
    "E5": 3500,
    "E6": 3000,
    "i4": 7000,
    "i6": 7000,
}

# The seven SHORT REST rooms. On the card their short-rest price is the same
# figure as the half-day column.
SHORT_REST = {
    "A6": 4000,
    "D2": 4000,
    "D3": 3500,
    "E5": 3500,
    "E6": 3000,
    "i4": 7000,
    "i6": 7000,
}


def load_tiers(apps, schema_editor):
    Room = apps.get_model("rooms", "Room")
    for room_number, price in HALF_DAY.items():
        Room.objects.filter(room_number=room_number).update(
            half_day_price=Decimal(price))
    for room_number, price in SHORT_REST.items():
        Room.objects.filter(room_number=room_number).update(
            short_rest_price=Decimal(price))


def unload_tiers(apps, schema_editor):
    Room = apps.get_model("rooms", "Room")
    Room.objects.filter(room_number__in=list(HALF_DAY)).update(
        half_day_price=None)
    Room.objects.filter(room_number__in=list(SHORT_REST)).update(
        short_rest_price=None)


class Migration(migrations.Migration):

    dependencies = [
        ("rooms", "0006_room_rates_and_is_active"),
    ]

    operations = [
        migrations.RunPython(load_tiers, unload_tiers),
    ]
