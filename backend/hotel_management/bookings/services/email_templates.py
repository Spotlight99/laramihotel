"""Server-rendered booking confirmation email.

The EmailJS template body is a single ``{{{html}}}`` placeholder, so the whole
message is built here and passed in as one variable. Everything is inline-CSS,
table-based, and image-free: that keeps it under EmailJS's 50KB variable limit,
survives Outlook's Word engine, and gives a healthy text-to-markup ratio
(image-heavy mail is a spam signal).

Design rules (see the deliverability research):
- 600px single column, web-safe fonts (Georgia headings, Arial body).
- Off-white ground, ink text, one gold accent used sparingly.
- Reads like a receipt, not a brochure: no "unforgettable stay" copy, no
  exclamation marks, no gradients, no icon rows.
"""

from decimal import Decimal, InvalidOperation
from html import escape

from django.conf import settings
from django.utils import timezone

# Brand tokens (kept here so the email and the site stay in step).
INK = "#1F1D1A"
MUTED = "#8A8172"
HAIRLINE = "#E8E1D4"
GROUND = "#FBF9F5"
CARD = "#FFFFFF"
GOLD = "#C8A96A"
GOLD_INK = "#241F14"

CURRENCY_SYMBOLS = {"NGN": "\u20a6", "USD": "$", "GBP": "\u00a3", "EUR": "\u20ac"}


def _money(amount, currency: str) -> str:
    symbol = CURRENCY_SYMBOLS.get((currency or "").upper(), "")
    try:
        value = Decimal(amount or 0)
    except (InvalidOperation, TypeError):
        value = Decimal("0")
    return f"{symbol}{value:,.2f}"


def _long_date(value) -> str:
    if not value:
        return "\u2014"
    return value.strftime("%a, %d %b %Y")


def _short_date(value) -> str:
    if not value:
        return "\u2014"
    return value.strftime("%d %b %Y")


def _first_name(name: str) -> str:
    parts = (name or "").strip().split()
    return parts[0] if parts else "there"


# ``room_type`` is stored as an enum code whose *display* string is
# "Standard Room - ₦25,000/night" — too long for an email. Map to a clean
# label instead.
_ROOM_TYPE_LABELS = {
    "STANDARD": "Standard Room",
    "DELUXE": "Deluxe Room",
    "EXECUTIVE": "Executive Room",
    "SUITE": "Suite",
    "STUDIO": "Studio",
}


def _room_type_label(room) -> str:
    code = (getattr(room, "room_type", "") or "").upper()
    if code in _ROOM_TYPE_LABELS:
        return _ROOM_TYPE_LABELS[code]
    # Fall back to a title-cased code for any future type.
    return code.replace("_", " ").title() or "Room"


def _payment_label(booking) -> str:
    # ``booking.get_payment_status_display()`` returns the human label
    # ("Unpaid", "Paid", ...). Keep it short for the pill.
    try:
        return booking.get_payment_status_display()
    except Exception:
        return "Unpaid"


def build_subject(booking) -> str:
    """Plain, status-first subject. No spam words, no emoji."""
    return f"Booking confirmed \u2014 Kelvina Hotel (#{booking.reference})"


def build_preheader(booking, currency: str) -> str:
    """A fact the subject does not already carry."""
    return (
        f"Check-in {_short_date(booking.check_in)} \u00b7 "
        f"{booking.number_of_nights} night"
        f"{'s' if booking.number_of_nights != 1 else ''} \u00b7 "
        f"Total {_money(booking.total_price, currency)}"
    )


def _price_rows(booking, currency: str) -> str:
    total = Decimal(booking.total_price or 0)
    vat = Decimal(booking.vat_amount or 0)
    nights = booking.number_of_nights or 1
    rate = Decimal(booking.room.price_per_night or 0)
    label = escape(_room_type_label(booking.room))
    nights_label = f"{nights} night{'s' if nights != 1 else ''}"

    # A real receipt: rate on its own line, quantity beneath it, then the
    # total. Keeping the rate and the quantity on separate lines stops the
    # amount colliding with the description on narrow screens, and the
    # nowrap + left gutter keeps the figure intact in its own cell.
    amount = _money(rate if rate > 0 else total, currency)
    rows = [
        f'<tr>'
        f'<td style="padding:2px 0;font-size:14px;color:{INK};">{label}</td>'
        f'<td align="right" style="padding:2px 0 2px 16px;font-size:14px;color:{INK};'
        f'white-space:nowrap;">{amount}</td>'
        f'</tr>'
    ]
    qty = f"\u00d7 {nights_label}" if rate > 0 else f"{nights_label}"
    rows.append(
        f'<tr><td colspan="2" style="padding:0 0 8px 0;font-size:12px;color:{MUTED};">'
        f'{qty}</td></tr>'
    )

    rows.append(
        f'<tr><td colspan="2" style="border-top:1px solid {HAIRLINE};font-size:0;'
        f'line-height:0;height:1px;">&nbsp;</td></tr>'
    )
    rows.append(
        f'<tr>'
        f'<td style="padding-top:12px;font-size:15px;font-weight:bold;color:{INK};">Total</td>'
        f'<td align="right" style="padding-top:12px;padding-left:16px;font-size:15px;'
        f'font-weight:bold;color:{INK};white-space:nowrap;">{_money(total, currency)}</td>'
        f'</tr>'
    )
    if vat > 0:
        # Prices are VAT-inclusive: this line is informational and is NOT added
        # to the total above.
        rows.append(
            f'<tr><td colspan="2" align="right" style="padding-top:4px;font-size:12px;'
            f'color:{MUTED};">Includes VAT (7.5%): {_money(vat, currency)}</td></tr>'
        )
    return "".join(rows)


def _kv_row(label: str, value: str, muted: bool = False) -> str:
    colour = MUTED if muted else INK
    return (
        f'<tr>'
        f'<td style="padding:4px 0;font-size:14px;color:{colour};">{label}</td>'
        f'<td align="right" style="padding:4px 0;font-size:14px;color:{colour};">{value}</td>'
        f'</tr>'
    )


def _label(text: str) -> str:
    return (
        f'<div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;'
        f'color:{MUTED};padding-bottom:4px;">{text}</div>'
    )


def build_html(booking, *, hotel=None, reservation_url: str = "") -> str:
    """Return the full HTML body for a booking confirmation."""
    hotel = hotel or getattr(booking.room, "hotel", None)
    currency = settings.HOTEL_CURRENCY or "NGN"

    hotel_name = escape(getattr(hotel, "name", "Kelvina Hotel") or "Kelvina Hotel")
    hotel_address = escape(getattr(hotel, "address", "") or "")
    hotel_email = escape(getattr(hotel, "email", "") or "")
    hotel_phone = escape(getattr(hotel, "phone", "") or "")
    hotel_whatsapp = getattr(hotel, "manager_whatsapp", "") or hotel_phone or ""
    # The stored address ends in the state ("Rivers State"), not the city, so
    # don't derive the city from it — use a known value for this property.
    city = "Port Harcourt"

    wa_digits = "".join(ch for ch in hotel_whatsapp if ch.isdigit())
    wa_link = f"https://wa.me/{wa_digits}" if wa_digits else ""
    wa_anchor = (
        f'<a href="{escape(wa_link)}" style="color:{GOLD_INK};font-weight:bold;'
        f'text-decoration:underline;">WhatsApp</a>'
        if wa_link
        else "WhatsApp"
    )

    guest = escape(_first_name(booking.guest_name))
    reference = escape(booking.reference or str(booking.pk))
    room_label = f"{escape(_room_type_label(booking.room))} \u00b7 Room {escape(booking.room.room_number)}"
    guests = booking.number_of_guests or 1
    guests_label = f"{guests} guest{'s' if guests != 1 else ''}"
    payment = escape(_payment_label(booking))
    preheader = escape(build_preheader(booking, currency))

    # The payment pill: amber for unpaid, green-ish for paid.
    paid = (booking.payment_status or "").upper() in {"PAID", "DEPOSIT_PAID"}
    pill_border = "#3F7A5A" if paid else GOLD
    pill_text = "#2F5A43" if paid else "#7A5E22"

    button = ""
    if reservation_url:
        button = f"""
              <tr>
                <td style="padding:8px 40px 36px 40px;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td align="center" bgcolor="{GOLD}" style="border-radius:4px;">
                        <a href="{escape(reservation_url)}"
                           style="display:inline-block;padding:13px 26px;font-family:Arial,Helvetica,sans-serif;
                                  font-size:14px;font-weight:bold;letter-spacing:0.4px;color:{GOLD_INK};
                                  text-decoration:none;">View your reservation</a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>"""

    contact_line = " \u00b7 ".join([p for p in (hotel_phone, hotel_email) if p])

    return f"""<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="supported-color-schemes" content="light dark">
  <title>{escape(build_subject(booking))}</title>
  <style>
    /* Mobile: reclaim the 40px gutters so the content has room to breathe.
       Inline styles are the base (for clients that strip <head>); these
       media queries only tighten them on narrow screens. */
    @media only screen and (max-width: 480px) {{
      .wrap {{ padding: 20px 8px !important; }}
      .card {{ width: 100% !important; max-width: 100% !important; }}
      .px {{ padding-left: 22px !important; padding-right: 22px !important; }}
      .px-top {{ padding-top: 24px !important; }}
      .h1 {{ font-size: 24px !important; line-height: 1.3 !important; }}
      .date-col {{ display: block !important; width: 100% !important; padding: 0 0 14px 0 !important; }}
      .date-divider {{ border-left: 0 !important; border-top: 1px solid {HAIRLINE} !important;
                      padding: 14px 0 0 0 !important; }}
    }}
  </style>
</head>
<body style="margin:0;padding:0;background:{GROUND};-webkit-text-size-adjust:100%;">
  <div style="display:none;font-size:1px;color:{GROUND};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">{preheader}&#847;&zwnj;&#847;&zwnj;&#847;&zwnj;&#847;&zwnj;&#847;&zwnj;&#847;&zwnj;</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{GROUND};">
    <tr>
      <td align="center" class="wrap" style="padding:32px 12px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="card"
               style="width:600px;max-width:600px;background:{CARD};border:1px solid {HAIRLINE};">

          <!-- Brand -->
          <tr>
            <td class="px" style="padding:36px 40px 0 40px;">
              <div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:bold;
                          letter-spacing:0.5px;color:{INK};">{hotel_name}</div>
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:2px;
                          text-transform:uppercase;color:{MUTED};padding-top:4px;">{escape(city)}</div>
              <div style="height:2px;width:44px;background:{GOLD};margin-top:16px;font-size:0;line-height:0;">&nbsp;</div>
            </td>
          </tr>

          <!-- Headline -->
          <tr>
            <td class="px" style="padding:24px 40px 0 40px;">
              <div class="h1" style="font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;
                          color:{INK};">Booking confirmed</div>
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;
                          color:{MUTED};padding-top:8px;">Hi {guest}, thank you for booking with us.
                Here are your stay details.</div>
            </td>
          </tr>

          <!-- Details card -->
          <tr>
            <td class="px" style="padding:24px 40px 0 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                     style="background:{GROUND};border:1px solid {HAIRLINE};">
                <tr>
                  <td style="padding:20px 22px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="font-family:Arial,Helvetica,sans-serif;">
                          {_label("Reference")}
                          <div style="font-size:16px;font-weight:bold;color:{INK};">{reference}</div>
                        </td>
                        <td align="right" valign="top" style="font-family:Arial,Helvetica,sans-serif;">
                          {_label("Payment")}
                          <span style="display:inline-block;padding:3px 10px;border:1px solid {pill_border};
                                       border-radius:12px;font-size:12px;font-weight:bold;color:{pill_text};">
                            {payment}</span>
                        </td>
                      </tr>
                    </table>

                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                           style="margin-top:20px;font-family:Arial,Helvetica,sans-serif;">
                      <tr>
                        <td width="50%" valign="top" class="date-col" style="padding-right:12px;">
                          {_label("Check-in")}
                          <div style="font-size:15px;color:{INK};">{_long_date(booking.check_in)}</div>
                          <div style="font-size:13px;color:{MUTED};">from 14:00</div>
                        </td>
                        <td width="50%" valign="top" class="date-col date-divider"
                            style="padding-left:12px;border-left:1px solid {HAIRLINE};">
                          {_label("Check-out")}
                          <div style="font-size:15px;color:{INK};">{_long_date(booking.check_out)}</div>
                          <div style="font-size:13px;color:{MUTED};">by 11:00</div>
                        </td>
                      </tr>
                    </table>

                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                           style="margin-top:20px;font-family:Arial,Helvetica,sans-serif;">
                      <tr>
                        <td style="font-size:14px;color:{INK};padding-bottom:3px;">{room_label}</td>
                      </tr>
                      <tr>
                        <td style="font-size:14px;color:{MUTED};">{guests_label} \u00b7
                          {booking.number_of_nights} night{'s' if booking.number_of_nights != 1 else ''}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Price breakdown -->
          <tr>
            <td class="px" style="padding:20px 40px 0 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                     style="font-family:Arial,Helvetica,sans-serif;">
                {_price_rows(booking, currency)}
              </table>
            </td>
          </tr>

          <!-- What happens next -->
          <tr>
            <td class="px" style="padding:28px 40px 0 40px;font-family:Arial,Helvetica,sans-serif;">
              <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:{MUTED};
                          padding-bottom:10px;">What happens next</div>
              <div style="font-size:14px;line-height:1.7;color:{INK};">
                We are holding your room for the dates above. Please arrive after 14:00 on your
                check-in day and bring a valid ID. To settle payment or ask anything before you
                travel, message us on {wa_anchor}.
              </div>
            </td>
          </tr>

          {button}

          <!-- Contact + footer -->
          <tr>
            <td class="px" style="padding:0 40px 8px 40px;border-top:1px solid {HAIRLINE};">
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.7;
                          color:{MUTED};padding-top:20px;">
                {hotel_address}<br>{contact_line}
              </div>
            </td>
          </tr>
          <tr>
            <td class="px" style="padding:16px 40px 32px 40px;">
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;
                          color:{MUTED};">
                You are receiving this because you booked a stay at {hotel_name}.
                Booking reference {reference}.
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def build_plain(booking, *, hotel=None, reservation_url: str = "") -> str:
    """Plain-text alternative, for ESPs that support a text part."""
    hotel = hotel or getattr(booking.room, "hotel", None)
    currency = settings.HOTEL_CURRENCY or "NGN"
    hotel_name = getattr(hotel, "name", "Kelvina Hotel") or "Kelvina Hotel"

    lines = [
        f"{hotel_name} \u2014 Booking confirmed",
        "",
        f"Hi {_first_name(booking.guest_name)}, thank you for booking with us.",
        "",
        f"Reference: {booking.reference}",
        f"Payment:   {_payment_label(booking)}",
        f"Check-in:  {_long_date(booking.check_in)} (from 14:00)",
        f"Check-out: {_long_date(booking.check_out)} (by 11:00)",
        f"Room:      {_room_type_label(booking.room)} \u00b7 Room {booking.room.room_number}",
        f"Guests:    {booking.number_of_guests}",
        f"Nights:    {booking.number_of_nights}",
        f"Total:     {_money(booking.total_price, currency)}",
    ]
    if reservation_url:
        lines += ["", f"View your reservation: {reservation_url}"]
    lines += [
        "",
        "We are holding your room for the dates above. To settle payment or ask",
        "anything before you travel, message us on WhatsApp.",
        "",
        getattr(hotel, "address", "") or "",
        " ".join(p for p in (getattr(hotel, "phone", ""), getattr(hotel, "email", "")) if p),
    ]
    return "\n".join(lines)
