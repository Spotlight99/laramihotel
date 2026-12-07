'use client';

const steps = [
  { title: 'Reservation received', detail: 'Your booking request was safely recorded.' },
  { title: 'Payment verification', detail: 'Send your payment receipt on WhatsApp for confirmation.' },
  { title: 'Reservation confirmed', detail: 'We activate your stay once payment is verified.' },
];

export default function BookingTimeline() {
  return (
    <section className="rounded-[6px] border border-forest-900/10 bg-white p-6">
      <h2 className="font-display text-xl tracking-tight text-forest-950">What happens next</h2>

      <ol className="mt-5 space-y-4">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-4">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-forest-900/15 text-[12px] font-semibold text-forest-700">
              {index + 1}
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-forest-950">{step.title}</p>
              <p className="mt-0.5 text-[13px] leading-6 text-forest-600">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
