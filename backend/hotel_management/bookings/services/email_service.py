"""Booking confirmation email via EmailJS.

EmailJS is used rather than SMTP because it works from a serverless/free-tier
host with no mailbox setup. The EmailJS template body is a single
``{{{html}}}`` placeholder, so the full message is rendered here (see
``email_templates``) and passed in as one variable — otherwise the email goes
out with an empty body.

If EmailJS is not configured the send is skipped quietly so booking creation
never fails because of email.
"""

import logging

import requests
from django.conf import settings

from . import email_templates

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

    hotel = getattr(booking.room, "hotel", None)
    reservation_url = (
        f"{settings.FRONTEND_BASE_URL}/reservation"
        f"?id={booking.pk}&email={booking.guest_email}"
    )

    html_body = email_templates.build_html(
        booking, hotel=hotel, reservation_url=reservation_url
    )
    plain_body = email_templates.build_plain(
        booking, hotel=hotel, reservation_url=reservation_url
    )

    template_params = {
        "to_email": booking.guest_email,
        "to_name": booking.guest_name,
        "subject": email_templates.build_subject(booking),
        "preheader": email_templates.build_preheader(
            booking, settings.HOTEL_CURRENCY
        ),
        # Triple-braced in the template so this HTML is injected raw.
        "html": html_body,
        "plain": plain_body,
        "booking_reference": booking.reference or str(booking.pk),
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
        "reservation_url": reservation_url,
        "hotel_name": getattr(hotel, "name", "Kelvina Hotel"),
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


def _post_emailjs(template_params: dict) -> bool:
    """Shared EmailJS POST used by every mail type (same pipe, same
    failure handling: log, never raise into a request cycle)."""
    if not (
        settings.EMAILJS_SERVICE_ID
        and settings.EMAILJS_PUBLIC_KEY
        and settings.EMAILJS_TEMPLATE_ID
    ):
        logger.warning("EmailJS not configured; skipping email send.")
        return False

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


def send_password_reset(email: str, reset_url: str) -> bool:
    """Branded admin password-reset email (same structure as booking mail).

    The reset_url is minted by Supabase Admin API; this only sends it.
    """
    html_body = email_templates.build_password_reset_html(reset_url)
    params = {
        "to_email": email,
        "email": email,
        "subject": "Reset your Kelvina Hotel admin password",
        "preheader": "Choose a new password. This link is single-use.",
        "html": html_body,
        "plain": (
            "Reset your Kelvina Hotel admin password\n\n"
            "We received a request to reset your admin password. "
            "Open this link to choose a new one:\n\n"
            f"{reset_url}\n\n"
            "Did not request this? Ignore this email — your password "
            "stays unchanged.\n\n"
            "Kelvina Hotel · +234 814 680 0508"
        ),
        "reset_url": reset_url,
    }
    return _post_emailjs(params)
