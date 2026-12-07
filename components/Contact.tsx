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
          <section id="contact" className="bg-[#faf8f3] py-20 sm:py-28">
                  <div className="mx-auto max-w-7xl px-6">
                            <div className="mb-12 max-w-2xl">
                                        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-600">
                                                      Contact
                                                    </p>
                                        <h2 className="font-display text-3xl font-medium tracking-tight text-forest-950 sm:text-4xl">
                                                      Get in touch
                                                    </h2>
                                        <p className="mt-3 text-[15px] leading-relaxed text-forest-700">
                                                      Questions about a room, an event or a stay? Reach our reception team
                                                      directly, or reserve online in a few steps.
                                                    </p>
                                      </div>

                            <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
                                        {/* Contact channels */}
                                        <div className="space-y-3 lg:col-span-3">
                                                    {contactChannels.map((c) => (
                          <a
                                            key={c.label}
                                            href={c.href}
                                            target={c.href.startsWith("http") ? "_blank" : undefined}
                                            rel={c.href.startsWith("http") ? "noopener noreferrer" : undefined}
                                            className="group flex items-center gap-4 rounded-2xl border border-forest-900/10 bg-white p-5 transition-shadow hover:shadow-md"
                                          >
                                            <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-gold-500/10 text-gold-600">
                                                                {c.icon}
                                                              </div>
                                            <div className="min-w-0">
                                                                <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider text-forest-500">
                                                                                      {c.label}
                                                                                    </p>
                                                                <p className="truncate text-[15px] font-medium text-forest-950">{c.value}</p>
                                                                <p className="mt-0.5 text-xs text-forest-500">{c.note}</p>
                                                              </div>
                                          </a>
                        ))}

                                                      <div className="flex items-center gap-4 rounded-2xl border border-forest-900/10 bg-white p-5">
                                                                      <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-gold-500/10 text-gold-600">
                                                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} className="h-6 w-6" aria-hidden="true">
                                                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                                                                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                                                                                                          </svg>
                                                                                      </div>
                                                                      <div className="min-w-0">
                                                                                        <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider text-forest-500">
                                                                                                            Visit us
                                                                                                          </p>
                                                                                        <p className="text-[15px] font-medium text-forest-950">No 10 Chief Chung Street, Aleto Eleme</p>
                                                                                        <p className="mt-0.5 text-xs text-forest-500">Rivers State, Nigeria</p>
                                                                                      </div>
                                                                    </div>
                                                    </div>

                                        {/* Reserve online */}
                                        <div className="lg:col-span-2">
                                                      <div className="flex h-full flex-col justify-between rounded-2xl bg-forest-950 p-8">
                                                                      <div>
                                                                                        <h3 className="mb-3 font-display text-2xl font-medium text-white">Ready to book?</h3>
                                                                                        <p className="mb-6 text-sm leading-relaxed text-white/60">
                                                                                                            Check live availability for your dates and reserve in a few steps.
                                                                                                            Payment is confirmed over WhatsApp with your receipt.
                                                                                                          </p>
                                                                                        <ul className="space-y-2.5 text-sm text-white/70">
                                                                                                            {["Live room availability", "Instant booking reference", "Free cancellation any time before check-in"].map((t) => (
                                <li key={t} className="flex items-start gap-2.5">
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="mt-0.5 flex-shrink-0 text-gold-400" aria-hidden="true">
                                                                                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                                                                                </svg>
                                                        {t}
                                                      </li>
                              ))}
                                                                                                          </ul>
                                                                                      </div>
                                                                      <Link
                                                                                        href="#rooms"
                                                                                        className="btn-gold mt-8 inline-flex items-center justify-center rounded-full py-3.5 text-sm font-semibold"
                                                                                      >
                                                                                        Book a room
                                                                                      </Link>
                                                                    </div>
                                                    </div>
                                      </div>
                          </div>
                </section>
        );
}
