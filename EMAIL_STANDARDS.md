# Email Standards — Kelvina Hotel (standing rule)

**Recorded 2026-12-10 at Emmanuel's instruction.** Going forward, whenever
this project reaches a stage involving emails, every message follows the
structure already used by the booking emails. No generic/default templates.

## The structure (from `backend/hotel_management/bookings/services/email_templates.py`)

- 600px table-based layout, inline CSS only (email-client safe)
- Off-white ground `#FBF9F5`, white card `#FFFFFF`, ink text `#1F1D1A`,
  muted `#4A453C` / `#8A8172`, one gold accent `#9A6F14`
- Georgia for headings, Arial/Helvetica for body — no web fonts, no images
- Header: hotel wordmark + uppercase section label, hairline rule
- One clear heading, plain calm copy, **no exclamation marks**
- One primary dark button; plain-text fallback link beneath it
- Info box (tinted) only where it adds safety/context
- Footer: hairline, hotel address, phone, email
- Every email ships an HTML part **and** a plain-text part

## Applied so far

| Email | Template |
|---|---|
| Booking confirmation | `build_confirmation_html` / `_plain` |
| Booking cancellation | `build_cancellation_html` / `_plain` |
| Admin password reset | `build_password_reset_html` (2026-12-10) |

## Rule for future email work

Any new transactional email (receipts, reminders, staff alerts…) is built
into `email_templates.py` following the structure above and sent through
the same EmailJS pipe in `email_service.py`. Never ship a provider-default
template (Supabase/EmailJS defaults) to a guest or staff member.
