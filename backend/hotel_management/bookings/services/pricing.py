from decimal import Decimal, ROUND_HALF_UP

# Room rates are quoted VAT-inclusive, so the guest pays exactly the nightly
# rate x nights. VAT is the portion already embedded in that total, shown on
# receipts as "includes VAT".
VAT_RATE = Decimal("0.075")

# A booking is one of three rate types:
#   NIGHT      - the standard overnight stay, billed per night.
#   HALF_DAY   - a 4-hour stay on a single day, billed once.
#   SHORT_REST - a short stay on a single day, billed once.
RATE_NIGHT = "NIGHT"
RATE_HALF_DAY = "HALF_DAY"
RATE_SHORT_REST = "SHORT_REST"


def _money(value):
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _daily_rate(room, rate_type):
    """The flat one-day price for a half-day / short-rest stay."""
    if rate_type == RATE_HALF_DAY:
        if room.half_day_price is None:
            raise ValueError("This room does not offer a half-day rate.")
        return Decimal(room.half_day_price)
    if rate_type == RATE_SHORT_REST:
        # A room sells a short rest only when the rate card gives it one, so
        # never borrow the half-day price: a half-day room is not a short-rest
        # room and would otherwise be sold at a rate the hotel does not offer.
        if room.short_rest_price is None:
            raise ValueError("This room does not offer a short-rest rate.")
        return Decimal(room.short_rest_price)
    raise ValueError("Unknown rate type.")


def calculate_booking_price(room, check_in, check_out, rate_type=RATE_NIGHT):
    """
    Calculates booking pricing. Prices are VAT-inclusive.

    Half-day and short-rest stays are single-day rates: the guest arrives and
    leaves on the same calendar day, so check_out must equal check_in and the
    flat daily price is charged once.

    Returns:
        {
            "nights": int,           # 0 for same-day stays
            "rate_type": str,
            "total": Decimal,        # amount the guest pays
            "vat_included": Decimal, # VAT portion embedded in total
        }
    """
    if rate_type not in (RATE_NIGHT, RATE_HALF_DAY, RATE_SHORT_REST):
        raise ValueError("Unknown rate type.")

    if rate_type == RATE_NIGHT:
        nights = (check_out - check_in).days
        if nights < 1:
            raise ValueError("Booking must be at least one night.")
        total = _money(Decimal(room.price_per_night) * Decimal(nights))
    else:
        # Same-day rates are a flat charge for the day; the caller normalises
        # the dates (check_out = check_in + 1 day) so the room is blocked for
        # that whole day.
        nights = 0
        total = _money(_daily_rate(room, rate_type))

    vat_included = _money(total - (total / (Decimal("1") + VAT_RATE)))

    return {
        "nights": nights,
        "rate_type": rate_type,
        "total": total,
        "vat_included": vat_included,
    }
