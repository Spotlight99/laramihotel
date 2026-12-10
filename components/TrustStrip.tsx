import CountUp from "@/components/CountUp";
import Reveal from "@/components/Reveal";

/**
 * Animated proof strip under the hero: real numbers only (29 rooms, 24/7
 * reception, direct-booking rates). Counters server-render their final
 * value; JS merely animates towards it.
 */
const STATS: { value: number; suffix?: string; label: string }[] = [
  { value: 29, label: "Rooms & suites" },
  { value: 24, suffix: "/7", label: "Reception & power" },
  { value: 3, label: "Stay rates — overnight, half-day, short rest" },
];

const MARQUEE_ITEMS = [
  "Free Wi-Fi",
  "In-house restaurant",
  "Barbecue & grilling",
  "Karaoke lounge",
  "Salon services",
  "24-hour security & CCTV",
  "Secure parking",
  "Book direct — no agent fees",
];

export default function TrustStrip() {
  return (
    <section aria-label="Hotel highlights" className="border-b border-forest-900/10 bg-white">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Reveal>
          <dl className="grid grid-cols-1 gap-8 text-center sm:grid-cols-3">
            {STATS.map((s) => (
              <div key={s.label}>
                <dd className="font-display text-4xl font-medium text-forest-950">
                  <CountUp value={s.value} suffix={s.suffix ?? ""} />
                </dd>
                <dt className="mt-1 text-[12px] font-semibold uppercase tracking-[0.18em] text-forest-600">{s.label}</dt>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>

      {/* Gentle marquee — decorative duplicate is aria-hidden; pauses on hover/focus */}
      <div className="marquee overflow-hidden border-t border-forest-900/[0.07] py-3" aria-hidden="false">
        <div className="marquee-track">
          {[0, 1].map((copy) => (
            <div key={copy} aria-hidden={copy === 1} className="flex shrink-0 items-center">
              {MARQUEE_ITEMS.map((item) => (
                <span key={`${copy}-${item}`} className="flex items-center whitespace-nowrap text-[12px] font-semibold uppercase tracking-[0.18em] text-forest-600">
                  <span className="px-6">{item}</span>
                  <span className="text-gold-500" aria-hidden="true">✦</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
