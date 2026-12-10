import { Check } from "lucide-react";
import clsx from "clsx";

function cn(...inputs: (string | false | null | undefined)[]) {
  return clsx(...inputs);
}

export interface ActivityItem {
  id: number | string;
  actor_display: string;
  actor_type: string;
  summary: string;
  changes?: Record<string, { old: string | null; new: string | null }>;
  created_at?: string;
  time?: string;
}

const FIELD_LABELS: Record<string, string> = {
  status: "status",
  payment_status: "payment",
  amount_paid: "amount paid",
  total_price: "total price",
  price_per_night: "nightly price",
  half_day_price: "half-day price",
  short_rest_price: "short-rest price",
  is_available: "availability",
  is_active: "active",
  capacity: "capacity",
  room_number: "room number",
  room_type: "type",
  check_in: "check-in",
  check_out: "check-out",
  guest_name: "guest name",
  guest_email: "guest email",
  guest_phone: "guest phone",
  name: "hotel name",
  description: "description",
  address: "address",
  phone: "phone",
  email: "email",
  manager_whatsapp: "manager WhatsApp",
  amenities: "amenities",
  display_name: "name",
  star_rating: "star rating",
  property_type: "property type",
  website: "website",
  country: "country",
  payment_template: "payment template",
  brand_color: "brand colour",
};

// Friendly names for the raw enum values stored in field diffs.
const VALUE_LABELS: Record<string, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  CHECKED_IN: "Checked in",
  CHECKED_OUT: "Checked out",
  CANCELLED: "Cancelled",
  PAID: "Paid",
  UNPAID: "Unpaid",
  PARTIAL: "Partly paid",
  AVAILABLE: "Available",
  OCCUPIED: "Occupied",
  MAINTENANCE: "Maintenance",
  CLEANING: "Cleaning",
  OUT_OF_SERVICE: "Out of service",
};

function humanValue(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  if (value === "true") return "Yes";
  if (value === "false") return "No";
  return VALUE_LABELS[value] ?? value;
}

function formatTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" });
  if (sameDay) return `Today, ${time}`;
  const date = d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `${date}, ${time}`;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name.trim()[0] || "?").toUpperCase();
}

/**
 * One history row: who did it (manager name / guest / system), what
 * changed — including field-level old → new diffs — and when.
 */
export default function ActivityRow({ item }: { item: ActivityItem }) {
  const changes = item.changes ?? {};
  const changeEntries = Object.entries(changes);
  const initials = item.actor_type === "system" ? "K" : initialsOf(item.actor_display || "?");

  return (
    <div className="flex items-start gap-3">
      <div
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
          item.actor_type === "manager"
            ? "bg-[#0F172A] text-white"
            : item.actor_type === "guest"
              ? "bg-emerald-100 text-emerald-700"
              : "bg-[#C8A96A]/20 text-[#8a6f3c]",
        )}
        aria-hidden="true"
      >
        {initials}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug text-slate-700">
          <span className="font-semibold text-[#0F172A]">{item.actor_display}</span>{" "}
          {item.summary}
        </p>
        {changeEntries.length > 0 && (
          <ul className="mt-1.5 space-y-0.5">
            {changeEntries.map(([field, delta]) => (
              <li key={field} className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                <span className="capitalize">{FIELD_LABELS[field] ?? field}:</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 line-through decoration-slate-300">
                  {humanValue(delta.old)}
                </span>
                <span aria-hidden="true">→</span>
                <span className="inline-flex items-center gap-1 rounded bg-[#C8A96A]/15 px-1.5 py-0.5 font-medium text-[#8a6f3c]">
                  <Check className="h-3 w-3" />
                  {humanValue(delta.new)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-xs text-slate-400">{item.time ?? formatTime(item.created_at)}</p>
      </div>
    </div>
  );
}
