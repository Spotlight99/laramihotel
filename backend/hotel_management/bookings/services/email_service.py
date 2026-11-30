"""Booking confirmation email via EmailJS.

EmailJS is used rather than SMTP because it works from a serverless/free-tier
host with no mailbox setup: the template and sender live in the EmailJS
dashboard, and we just POST the variables. If EmailJS is not configured the
send is skipped quietly so booking creation never fails because of email.
"""

import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


def _configured() -> bool:
    return all(
        [
            settings.EMAILJS_SERVICE_ID,
            settings.EMAILJS_TEMPLATE_ID,
            settings.EMAILJS_PUBLIC_KEY,
        ]
    )


def send_booking_confirmation(booking) -> bool:
    """Send a confirmation email for a booking. Returns True if accepted."""
    if not _configured():
        logger.info("EmailJS not configured; skipping booking confirmation email.")
        return False

    reference = booking.reference or str(booking.pk)
    template_params = {
        "to_email": booking.guest_email,
        "to_name": booking.guest_name,
        "booking_reference": reference,
        "guest_name": booking.guest_name,
        "room_number": booking.room.room_number,
        "room_type": booking.room.room_type,
        "check_in": booking.check_in.isoformat() if booking.check_in else "",
        "check_out": booking.check_out.isoformat() if booking.check_out else "",
        "number_of_nights": booking.number_of_nights,
        "number_of_guests": booking.number_of_guests,
        "total_price": f"{booking.total_price:,.2f}",
        "currency": settings.HOTEL_CURRENCY,
        "payment_status": booking.get_payment_status_display(),
        "reservation_url": f"{settings.FRONTEND_BASE_URL}/reservation?id={booking.pk}&email={booking.guest_email}",
        "hotel_name": "Kelvina Holiday Hotel",
        "hotel_phone": settings.MANAGER_WHATSAPP,
    }

    payload = {
        "service_id": settings.EMAILJS_SERVICE_ID,
        "template_id": settings.EMAILJS_TEMPLATE_ID,
        "user_id": settings.EMAILJS_PUBLIC_KEY,
        "template_params": template_params,
    }
    if settings.EMAILJS_PRIVATE_KEY:
        payload["accessToken"] = settings.EMAILJS_PRIVATE_KEY

    try:
        response = requests.post(settings.EMAILJS_API_URL, json=payload, timeout=10)
        if response.status_code >= 400:
            logger.warning(
                "EmailJS send failed (%s): %s",
                response.status_code,
                response.text[:500],
            )
            return False
        return True
    except requests.RequestException as exc:
        logger.warning("EmailJS request error: %s", exc)
        return False
