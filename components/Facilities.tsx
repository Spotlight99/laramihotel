const facilities = [
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    title:       "Restaurant",
    description: "Enjoy delicious meals at our in-house restaurant with diverse menu options.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
        <path strokeLinecap="round" strokeLinejoin="round" d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.319m.009-.01l-.01.01m5.699-9.368a1.5 1.5 0 11-2.121-2.121m5.304 7.475l-3.182 3.182m3.182-3.182l3.182 3.182" />
      </svg>
    ),
    title:       "Lounge",
    description: "Relax and unwind in our comfortable lounge area with modern amenities.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 9l10.5-10.5M9 9l-3-3m3 3L21 21m-12-12l12 12" />
      </svg>
    ),
    title:       "Karaoke Club",
    description: "Experience fun nights with our state-of-the-art karaoke entertainment.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-18-10.5a6 6 0 00-3 5.197M16.5 4.5a6 6 0 010 11.999m3 0a6 6 0 100-11.999" />
      </svg>
    ),
    title:       "Salon Services",
    description: "Professional salon and spa services to pamper and refresh yourself.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.638 5.214m8.4-1.326a10.726 10.726 0 015.31 2.51M9 12l4 4L21 7" />
      </svg>
    ),
    title:       "Barbecue & Grilling",
    description: "Enjoy outdoor BBQ and grilling facilities for special occasions.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
      </svg>
    ),
    title:       "24hr Security",
    description: "Professional security team and CCTV surveillance keeps you safe all day.",
  },
];

import Reveal from "@/components/Reveal";

export default function Facilities() {
  return (
    <section id="facilities" className="relative overflow-hidden bg-forest-950 py-20 sm:py-28">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute right-0 top-0 h-96 w-96 rounded-full bg-gold-500/[0.06] blur-3xl" />
        <div className="absolute bottom-0 left-0 h-80 w-80 rounded-full bg-forest-700/30 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-6">
        <Reveal className="mb-14 max-w-2xl">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-300">
            Hotel Facilities
          </p>
          <h2 className="font-display text-3xl font-medium tracking-tight text-white sm:text-4xl">
            Everything you need, on site
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-white/60">
            From a full-service restaurant to a karaoke lounge and round-the-clock
            security, the essentials are taken care of.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {facilities.map((f, i) => (
            <Reveal key={f.title} delay={Math.min(i, 5) * 75} className="group bg-forest-950 p-8 transition-colors hover:bg-forest-900">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gold-500/10 text-gold-300 transition-colors group-hover:bg-gold-500/20">
                {f.icon}
              </div>
              <h3 className="mb-1.5 font-display text-lg font-medium text-white">{f.title}</h3>
              <p className="text-[13px] leading-relaxed text-white/55">{f.description}</p>
            </Reveal>
          ))}
        </div>

        <Reveal variant="scale" className="mt-12 flex flex-col items-start justify-between gap-5 rounded-2xl border border-gold-500/20 bg-gold-500/[0.07] p-7 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-lg font-medium text-white">Ready when you are</h3>
            <p className="mt-1 text-[13px] text-white/60">Reserve a room at Kelvina Hotel today.</p>
          </div>
          <a
            href="#rooms"
            className="btn-gold whitespace-nowrap rounded-full px-7 py-3 text-[13px] font-semibold"
          >
            View rooms &amp; rates
          </a>
        </Reveal>
      </div>
    </section>
  );
}
