from decimal import Decimal, ROUND_HALF_UP

# Room rates are quoted VAT-inclusive, so the guest pays exactly the nightly
# rate x nights. VAT is the portion already embedded in that total, shown on
# receipts as "includes VAT".
VAT_RATE = Decimal("0.075")


def _money(value):
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def calculate_booking_price(room, check_in, check_out):
    """
    Calculates booking pricing. Prices are VAT-inclusive.

    Returns:
        {
            "nights": int,
            "total": Decimal,        # amount the guest pays
            "vat_included": Decimal, # VAT portion embedded in total
        }
    """
    nights = (check_out - check_in).days
    if nights < 1:
        raise ValueError("Booking must be at least one night.")

    total = _money(Decimal(room.price_per_night) * Decimal(nights))
    vat_included = _money(total - (total / (Decimal("1") + VAT_RATE)))

    return {
        "nights": nights,
        "total": total,
        "vat_included": vat_included,
    }
