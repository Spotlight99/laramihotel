'use client';

import clsx from 'clsx';

// ─── Design tokens (Kelvina admin design) ─────────────────────────────────────
export const NAVY = '#0F172A';
export const GOLD = '#C8A96A';

// ─── Status badges ────────────────────────────────────────────────────────────
type Tone = 'emerald' | 'slate' | 'amber' | 'blue' | 'red' | 'orange';

const TONE_CLS: Record<Tone, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  red: 'bg-red-50 text-red-600 border-red-200',
  orange: 'bg-orange-50 text-orange-700 border-orange-200',
};

function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
        TONE_CLS[tone]
      )}
    >
      {children}
    </span>
  );
}

const ROOM_STATUS: Record<string, { label: string; tone: Tone }> = {
  AVAILABLE: { label: 'Available', tone: 'emerald' },
  OCCUPIED: { label: 'Occupied', tone: 'slate' },
  RESERVED: { label: 'Reserved', tone: 'amber' },
  MAINTENANCE: { label: 'Maintenance', tone: 'orange' },
};

const BOOKING_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: 'Pending', tone: 'amber' },
  CONFIRMED: { label: 'Confirmed', tone: 'blue' },
  CHECKED_IN: { label: 'Checked In', tone: 'emerald' },
  CHECKED_OUT: { label: 'Checked Out', tone: 'slate' },
  COMPLETED: { label: 'Completed', tone: 'slate' },
  CANCELLED: { label: 'Cancelled', tone: 'red' },
};

export function RoomStatusBadge({ status }: { status: string }) {
  const meta = ROOM_STATUS[(status || '').toUpperCase()] ?? { label: status, tone: 'slate' as Tone };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function BookingStatusBadge({ status }: { status: string }) {
  const meta = BOOKING_STATUS[(status || '').toUpperCase()] ?? { label: status, tone: 'slate' as Tone };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  UNPAID: { label: 'Unpaid', tone: 'red' },
  DEPOSIT_PAID: { label: 'Deposit Paid', tone: 'amber' },
  PAID: { label: 'Paid', tone: 'emerald' },
  REFUNDED: { label: 'Refunded', tone: 'slate' },
};

export function PaymentStatusBadge({ status }: { status: string }) {
  const meta = PAYMENT_STATUS[(status || 'UNPAID').toUpperCase()] ?? {
    label: status || 'Unpaid',
    tone: 'slate' as Tone,
  };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

// ─── Form fields ──────────────────────────────────────────────────────────────
const fieldBase =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 outline-none transition focus:border-[#C8A96A] focus:ring-2 focus:ring-[#C8A96A]/25';

function FieldShell({
  label,
  required,
  hint,
  children,
}: {
  label?: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-sm font-medium text-slate-700">
          {label}
          {required && <span className="text-red-400 ml-0.5">*</span>}
        </label>
      )}
      {children}
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function Input({
  label,
  required,
  hint,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; required?: boolean; hint?: string }) {
  return (
    <FieldShell label={label} required={required} hint={hint}>
      <input {...props} className={clsx(fieldBase, className)} />
    </FieldShell>
  );
}

export function Textarea({
  label,
  required,
  hint,
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; required?: boolean; hint?: string }) {
  return (
    <FieldShell label={label} required={required} hint={hint}>
      <textarea {...props} className={clsx(fieldBase, 'resize-none', className)} />
    </FieldShell>
  );
}

export function Select({
  label,
  required,
  hint,
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string; required?: boolean; hint?: string }) {
  return (
    <FieldShell label={label} required={required} hint={hint}>
      <select {...props} className={clsx(fieldBase, 'appearance-none', className)}>
        {children}
      </select>
    </FieldShell>
  );
}

// ─── Feedback ─────────────────────────────────────────────────────────────────
export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-[#C8A96A]" />
      {label}
    </div>
  );
}

// ─── Skeleton loaders ─────────────────────────────────────────────────────────
// Full-page loading states that mirror the real layout (no more bare
// spinners). `animate-pulse` blocks with the same shapes the loaded page
// will have, so the page doesn't jump when data arrives.

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={clsx('animate-pulse rounded-lg bg-slate-200/80', className)} />;
}

function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={clsx('rounded-2xl border border-slate-100 bg-white p-5 shadow-sm', className)}>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-3 h-8 w-32" />
      <Skeleton className="mt-2 h-3 w-40" />
    </div>
  );
}

/** Dashboard: KPI cards + panels outline. */
export function DashboardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5" role="status" aria-label="Loading dashboard">
      <div className="flex items-end justify-between">
        <div>
          <Skeleton className="h-7 w-44" />
          <Skeleton className="mt-2 h-4 w-56" />
        </div>
        <Skeleton className="h-4 w-24" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SkeletonCard /><SkeletonCard /><SkeletonCard /><SkeletonCard />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm lg:col-span-2">
          <Skeleton className="h-4 w-36" />
          <div className="mt-4 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="flex-1"><Skeleton className="h-3.5 w-2/3" /><Skeleton className="mt-1.5 h-3 w-1/3" /></div>
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <Skeleton className="h-4 w-28" />
          <div className="mt-4 space-y-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Table-shaped pages (Bookings / Rooms / History list). */
export function TableSkeleton({ rows = 6, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm" role="status" aria-label={label}>
      <div className="mb-4 flex flex-wrap gap-2">
        <Skeleton className="h-8 w-28 rounded-full" /><Skeleton className="h-8 w-28 rounded-full" /><Skeleton className="h-8 w-28 rounded-full" />
      </div>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-9 w-9 rounded-full" />
            <div className="flex-1"><Skeleton className="h-3.5 w-40" /><Skeleton className="mt-1.5 h-3 w-24" /></div>
            <Skeleton className="hidden h-4 w-24 md:block" />
            <Skeleton className="hidden h-4 w-20 lg:block" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Single-column form page (Hotel Info / Account Settings). */
export function FormSkeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="mx-auto w-full max-w-xl space-y-5" role="status" aria-label={label}>
      <div><Skeleton className="h-7 w-48" /><Skeleton className="mt-2 h-4 w-72" /></div>
      <div className="space-y-5 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <Skeleton className="h-11 w-11 rounded-full" />
          <div><Skeleton className="h-4 w-36" /><Skeleton className="mt-1.5 h-3 w-48" /></div>
        </div>
        {[0, 1, 2].map((i) => (
          <div key={i}><Skeleton className="h-3 w-28" /><Skeleton className="mt-2 h-10 w-full" /></div>
        ))}
        <Skeleton className="h-10 w-36" />
      </div>
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <p className="text-sm font-medium text-slate-600">{title}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ─── Page header ──────────────────────────────────────────────────────────────
export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0F172A]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// ─── Currency / date helpers ──────────────────────────────────────────────────
export function naira(value: number | string | null | undefined) {
  const n = Number(value || 0);
  return '₦' + n.toLocaleString('en-NG', { maximumFractionDigits: 0 });
}

export function formatDate(value?: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
