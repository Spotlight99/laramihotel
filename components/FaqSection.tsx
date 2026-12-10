import Reveal from "@/components/Reveal";
import { FAQ_ITEMS, faqJsonLd } from "@/lib/seo";

/**
 * Visible FAQ (same copy as the FAQPage JSON-LD in lib/seo.ts — schema must
 * match on-page content or Google ignores it). Native <details> keeps it
 * JS-free, keyboard-friendly and crawlable.
 */
export default function FaqSection() {
  return (
    <section id="faq" className="bg-white py-20 sm:py-28">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <div className="mx-auto max-w-4xl px-6">
        <Reveal className="mb-12 max-w-2xl">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-600">
            Good to know
          </p>
          <h2 className="font-display text-3xl font-medium tracking-tight text-forest-950 sm:text-4xl">
            Questions about staying with us
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-forest-700">
            Everything guests usually ask before booking Kelvina Hotel in Port Harcourt.
          </p>
        </Reveal>

        <div className="divide-y divide-forest-900/10 border-y border-forest-900/10">
          {FAQ_ITEMS.map((item, i) => (
            <Reveal key={item.question} delay={Math.min(i, 4) * 60}>
              <details className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-medium text-forest-950 marker:hidden [&::-webkit-details-marker]:hidden">
                  {item.question}
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-forest-900/15 text-forest-600 transition-transform duration-300 group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-forest-700">{item.answer}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
