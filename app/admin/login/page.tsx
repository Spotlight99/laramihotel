'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, MailCheck } from 'lucide-react';
import { signInWithPassword, supabase } from '@/lib/auth';
import { checkUserRole, assignRole } from '@/lib/roles';
import AuthShell from '@/components/auth/AuthShell';
import {
  AuthAlert,
  AuthField,
  AuthSubmit,
  AuthSuccess,
  PasswordInput,
  authInputClass,
} from '@/components/auth/AuthFields';

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password recovery state ("Forgot password?")
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { session } = await signInWithPassword(email.trim(), password);

      if (session) {
        // The role lookup is a convenience, not a gate — a slow or failed
        // check must never block a valid sign-in. The backend enforces
        // manager on every request anyway.
        try {
          const existingRole = await checkUserRole(session.user.id);

          if (!existingRole) {
            // No role assigned yet - assign 'manager' role
            const assigned = await assignRole(session.user.id, 'manager');
            if (!assigned) {
              console.warn('⚠️ Could not assign manager role, proceeding anyway');
            }
          } else if (existingRole !== 'manager') {
            setError('Only managers can access this portal');
            setLoading(false);
            return;
          }
        } catch (roleErr) {
          console.warn('⚠️ Role check unavailable, proceeding:', roleErr);
        }

        // Redirect to admin dashboard
        router.push('/admin');
      }
    } catch (err: any) {
      const message: string = err?.message || 'Login failed';
      // The #1 "locked out" cause is a typo'd password — say so plainly
      // and point at the reset flow instead of a raw Supabase string.
      if (/invalid login credentials/i.test(message)) {
        setError(
          'That email or password doesn’t match our records. Please check for typos — or reset your password below.',
        );
      } else if (/email not confirmed/i.test(message)) {
        setError(
          'This email hasn’t been confirmed yet. Reset your password below and we’ll email you a fresh link to set it.',
        );
      } else {
        setError(message);
      }
      setLoading(false);
    }
  };

  const handleSendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetSending(true);
    setResetError(null);
    try {
      // Branded reset via the backend (same email structure as booking
      // mail). The backend mints a real Supabase recovery link and sends
      // it through EmailJS; this stays fire-and-forget for privacy:
      // we show the same confirmation either way. If the backend is
      // unreachable, fall back to Supabase's own sender so a reset
      // still goes out.
      const resetEmailValue = resetEmail.trim();
      try {
        const apiBase = (
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api'
        ).replace(/\/$/, '');
        // The backend is on Render's free tier and can sleep — a cold
        // start takes ~50s. Without a timeout the button just keeps
        // rolling and the user assumes nothing happened. Bound the wait
        // at 20s, then fall back to Supabase's own sender below.
        const resp = await fetch(`${apiBase}/auth/password-reset/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: resetEmailValue }),
          signal: AbortSignal.timeout(20_000),
        });
        if (!resp.ok) throw new Error(`reset ${resp.status}`);
      } catch {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
          resetEmailValue,
          { redirectTo: `${window.location.origin}/admin/reset-password` },
        );
        if (resetErr) throw resetErr;
      }
      setResetSent(true);
    } catch (err: any) {
      setResetError(err?.message || 'Could not send the reset email. Please try again.');
    } finally {
      setResetSending(false);
    }
  };

  const openForgot = () => {
    setForgotOpen(true);
    setResetEmail(email.trim());
    setResetError(null);
    setResetSent(false);
  };

  const closeForgot = () => {
    setForgotOpen(false);
    setResetSent(false);
    setResetError(null);
  };

  return (
    <AuthShell
      eyebrow={forgotOpen ? 'Password recovery' : 'Manager portal'}
      title={forgotOpen ? 'Reset your password.' : 'Welcome back.'}
      intro={
        forgotOpen
          ? 'Enter the email you sign in with. We’ll send a private link to choose a new password.'
          : 'Sign in to manage rooms, reservations, payments, and today’s hotel operations.'
      }
    >
      {!forgotOpen ? (
        <form key="signin" onSubmit={handleLogin} className="auth-view space-y-5">
          {error && <AuthAlert message={error} />}

          <AuthField label="Email address">
            <input
              id="manager-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="manager@kelvinahotel.com"
              autoComplete="email"
              className={authInputClass}
              required
            />
          </AuthField>

          <AuthField
            label="Password"
            action={
              <button
                type="button"
                onClick={openForgot}
                className="text-[13px] font-semibold text-gold-600 transition-colors hover:text-gold-700 hover:underline"
              >
                Forgot password?
              </button>
            }
          >
            <PasswordInput
              id="manager-password"
              value={password}
              onChange={setPassword}
              placeholder="Your password"
              show={showPassword}
              onToggle={() => setShowPassword((value) => !value)}
            />
          </AuthField>

          <AuthSubmit loading={loading} loadingLabel="Signing in…">
            Sign in to the portal
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </AuthSubmit>

          <p className="pt-1 text-center text-[13px] leading-relaxed text-forest-800/60">
            Trouble signing in? Resetting your password takes less than a minute.
          </p>
        </form>
      ) : (
        <form key="forgot" onSubmit={handleSendReset} className="auth-view space-y-5">
          {resetError && <AuthAlert message={resetError} />}

          {resetSent ? (
            <AuthSuccess>
              <p className="font-semibold text-forest-950">Check your inbox</p>
              <p className="mt-1 text-forest-800/75">
                If <strong className="font-semibold text-forest-950">{resetEmail.trim()}</strong> belongs
                to a manager account, a reset link is on its way. It expires within the hour —
                open it on this device if you can, and check spam if it does not arrive.
              </p>
              <p className="mt-3 inline-flex items-center gap-2 text-[13px] font-medium text-forest-700">
                <MailCheck className="h-4 w-4" aria-hidden="true" />
                Ready when you are.
              </p>
            </AuthSuccess>
          ) : (
            <>
              <AuthField label="Email address">
                <input
                  id="reset-email"
                  type="email"
                  value={resetEmail}
                  onChange={(event) => setResetEmail(event.target.value)}
                  placeholder="manager@kelvinahotel.com"
                  autoComplete="email"
                  className={authInputClass}
                  required
                />
              </AuthField>

              <AuthSubmit loading={resetSending} loadingLabel="Sending your link…">
                Send reset link
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </AuthSubmit>

              <p className="text-center text-[13px] leading-relaxed text-forest-800/60">
                We’ll never show whether an email is registered. If it is, the link will arrive shortly.
              </p>
            </>
          )}

          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={closeForgot}
              className="group inline-flex items-center gap-1.5 text-[13px] font-semibold text-forest-800 transition-colors hover:text-forest-950"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-x-0.5" aria-hidden="true" />
              Back to sign in
            </button>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
