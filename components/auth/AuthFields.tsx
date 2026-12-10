import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';

export function AuthField({
  label,
  children,
  action,
}: {
  label: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-4">
        <label className="text-[13px] font-semibold text-forest-950">{label}</label>
        {action}
      </div>
      {children}
    </div>
  );
}

export const authInputClass =
  'w-full rounded-xl border border-forest-900/15 bg-white px-4 py-3.5 text-[15px] text-forest-950 shadow-[inset_0_1px_0_rgba(12,23,16,0.03)] outline-none transition placeholder:text-forest-800/35 focus:border-gold-500 focus:ring-4 focus:ring-gold-500/15 disabled:bg-forest-50';

export function PasswordInput({
  value,
  onChange,
  placeholder,
  autoComplete = 'current-password',
  show,
  onToggle,
  disabled,
  id,
  minLength,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete?: string;
  show: boolean;
  onToggle: () => void;
  disabled?: boolean;
  id?: string;
  minLength?: number;
}) {
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        minLength={minLength}
        disabled={disabled}
        required
        className={`${authInputClass} pr-12`}
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
        className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-lg text-forest-800/50 transition-colors hover:text-forest-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500/40"
      >
        {show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
      </button>
    </div>
  );
}

export function AuthAlert({ message }: { message: string }) {
  return (
    <div role="alert" className="auth-view flex items-start gap-3 rounded-xl border border-red-900/10 bg-red-50 px-4 py-3.5">
      <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-red-700" aria-hidden="true" />
      <p className="text-sm leading-relaxed text-red-800">{message}</p>
    </div>
  );
}

export function AuthSuccess({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="auth-view flex items-start gap-3 rounded-xl border border-forest-900/10 bg-forest-50 px-4 py-4">
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-forest-700" aria-hidden="true" />
      <div className="text-sm leading-relaxed text-forest-900">{children}</div>
    </div>
  );
}

export function AuthSubmit({
  loading,
  loadingLabel,
  children,
}: {
  loading: boolean;
  loadingLabel: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="btn-gold flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold tracking-wide disabled:cursor-not-allowed disabled:opacity-60"
      aria-busy={loading}
    >
      {loading ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-forest-950/25 border-t-forest-950" aria-hidden="true" />
          {loadingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
