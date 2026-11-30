import Link from "next/link";

const WHATSAPP_NUMBER = "2348146800508";

const contactChannels = [
  {
    label: "Call reception",
    value: "+234 814 680 0508",
    href: "tel:+2348146800508",
    note: "Open 24 hours, every day",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="w-6 h-6">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z"
        />
      </svg>
    ),
  },
  {
    label: "Chat on WhatsApp",
    value: "Message our team",
    href: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
      "Hello Kelvina Hotel, I have a question about my stay."
    )}`,
    note: "Fastest reply, usually within minutes",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
        <path d="M12 0C5.374 0 0 5.373 0 12c0 2.117.554 4.112 1.523 5.84L.057 23.882l6.233-1.637A11.947 11.947 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.818 9.818 0 01-5.01-1.377l-.36-.212-3.7.972.988-3.614-.237-.373A9.787 9.787 0 012.182 12C2.182 6.57 6.568 2.182 12 2.182c5.43 0 9.818 4.388 9.818 9.818 0 5.43-4.388 9.818-9.818 9.818z" />
      </svg>
    ),
  },
];

export default function Contact() {
  return (
    <section id="contact" className="py-28 bg-forest-900 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-px bg-gold-500/20" />
        <div className="absolute top-20 right-10 w-64 h-64 rounded-full bg-gold-500/5 blur-3xl" />
        <div className="absolute bottom-10 left-10 w-80 h-80 rounded-full bg-forest-700/20 blur-3xl" />
      </div>

      <div className="max-w-7xl mx-auto px-6 relative z-10">
        <div className="text-center mb-16">
          <p className="text-gold-400 text-xs tracking-[0.35em] uppercase font-body font-light mb-4">
            Contact
          </p>
          <div className="ornament-divider">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M7 0L8.3 5.7L14 7L8.3 8.3L7 14L5.7 8.3L0 7L5.7 5.7Z" fill="#c9901a" />
            </svg>
          </div>
          <h2 className="font-display text-white font-semibold text-4xl md:text-5xl mb-4">
            Get in Touch
          </h2>
          <p className="text-white/55 font-body font-light text-base md:text-lg max-w-xl mx-auto">
            Questions about a room, an event, or a stay? Reach our reception team
            directly, or reserve online in a few steps.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-10">
          {/* Contact channels */}
          <div className="lg:col-span-3 space-y-4">
            {contactChannels.map((c) => (
              <a
                key={c.label}
                href={c.href}
                target={c.href.startsWith("http") ? "_blank" : undefined}
                rel={c.href.startsWith("http") ? "noopener noreferrer" : undefined}
                className="group flex items-center gap-5 p-6 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/[0.08] hover:border-gold-500/30 transition-all duration-300"
              >
                <div className="w-14 h-14 rounded-2xl bg-gold-500/15 text-gold-400 flex items-center justify-center flex-shrink-0">
                  {c.icon}
                </div>
                <div className="min-w-0">
                  <p className="text-white/40 text-xs font-body uppercase tracking-wider mb-0.5">
                    {c.label}
                  </p>
                  <p className="text-white font-body font-medium text-base truncate">{c.value}</p>
                  <p className="text-white/45 font-body font-light text-xs mt-0.5">{c.note}</p>
                </div>
              </a>
            ))}

            <div className="flex items-center gap-5 p-6 rounded-2xl bg-white/5 border border-white/10">
              <div className="w-14 h-14 rounded-2xl bg-gold-500/15 text-gold-400 flex items-center justify-center flex-shrink-0">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="w-6 h-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-white/40 text-xs font-body uppercase tracking-wider mb-0.5">
                  Visit us
                </p>
                <p className="text-white font-body font-medium text-base">
                  No 10 Chief Chung Street, Aleto Eleme
                </p>
                <p className="text-white/45 font-body font-light text-xs mt-0.5">
                  Rivers State, Nigeria
                </p>
              </div>
            </div>
          </div>

          {/* Reserve online */}
          <div className="lg:col-span-2">
            <div className="h-full flex flex-col justify-between p-8 rounded-2xl bg-gradient-to-br from-gold-500/15 to-transparent border border-gold-500/25">
              <div>
                <h3 className="font-display text-white text-2xl font-semibold mb-3">Ready to book?</h3>
                <p className="text-white/60 font-body font-light text-sm leading-relaxed mb-6">
                  Check live availability for your dates and reserve in a few steps.
                  Payment is confirmed over WhatsApp with your receipt.
                </p>
                <ul className="space-y-2 text-white/55 font-body font-light text-sm">
                  <li>Live room availability</li>
                  <li>Instant booking reference</li>
                  <li>Free cancellation up to 24 hours before check-in</li>
                </ul>
              </div>
              <Link
                href="/booking"
                className="btn-gold mt-8 inline-flex items-center justify-center text-forest-900 font-bold font-body tracking-wider text-sm uppercase py-4 rounded-xl"
              >
                Book a Room
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
