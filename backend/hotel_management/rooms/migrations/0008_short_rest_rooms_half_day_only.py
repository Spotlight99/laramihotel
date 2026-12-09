from django.db import migrations

# 0007 loaded the rate card's "No half day" column into BOTH half_day_price
# and short_rest_price for the seven rooms the card marks SHORT REST. Those
# rooms sell a short rest only, so on a fresh database a guest would see two
# options at the same price ("Half day" and "Short rest").
#
# Production ended up with the correct split (short-rest rooms carry only
# short_rest_price), so this migration is a no-op there and fixes any
# database built from scratch. The prices themselves are untouched.

SHORT_REST_ROOMS = ["A6", "D2", "D3", "E5", "E6", "i4", "i6"]


def clear_half_day(apps, schema_editor):
    Room = apps.get_model("rooms", "Room")
    # Keep the short-rest price: only drop the duplicate half-day one.
    Room.objects.filter(
        room_number__in=SHORT_REST_ROOMS,
        short_rest_price__isnull=False,
    ).update(half_day_price=None)


def restore_half_day(apps, schema_editor):
    # Reverse: 0007 gave these rooms a half-day price equal to their
    # short-rest price, so put that figure back.
    Room = apps.get_model("rooms", "Room")
    for room in Room.objects.filter(
        room_number__in=SHORT_REST_ROOMS,
        short_rest_price__isnull=False,
    ):
        if room.half_day_price is None:
            room.half_day_price = room.short_rest_price
            room.save(update_fields=["half_day_price"])


class Migration(migrations.Migration):

    dependencies = [
        ("rooms", "0007_load_rate_card_tiers"),
    ]

    operations = [
        migrations.RunPython(clear_half_day, restore_half_day),
    ]
