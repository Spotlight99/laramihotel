'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/auth';
import AuthShell from '@/components/auth/AuthShell';
import {
  AuthAlert,
  AuthField,
  AuthSubmit,
  PasswordInput,
} from '@/components/auth/AuthFields';

/**
 * Lands here from the password-reset email ("Forgot password?" on the
 * login page). Supabase puts the recovery session in the URL; once it's
 * established the manager sets a new password and goes straight into
 * the portal — no remembering the old one, ever again.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let readyNow = false;

    const markReady = () => {
      if (cancelled) return;
      readyNow = true;
      setReady(true);
      setExpired(false);
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        markReady();
      }
    });

    // The Supabase recovery link lands with the tokens in the URL. On
    // some browsers (notably iOS Safari, incl. the in-app browser used
    // from Gmail) the automatic exchange does not complete, so we must
    // exchange them explicitly instead of just listening for a session
    // that never fires — otherwise the fields stay disabled and no
    // keyboard ever appears.
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error) {
          markReady();
          return;
        }
      } else {
        const hash = new URLSearchParams(window.location.hash.substring(1));
        const accessToken = hash.get('access_token');
        const refreshToken = hash.get('refresh_token');
        if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (!error) {
            markReady();
            return;
          }
        }
      }
      // Fallback: an existing session from the recovery link.
      const { data } = await supabase.auth.getSession();
      if (!cancelled && data.session) markReady();
    })();

    const timer = window.setTimeout(() => {
      if (!cancelled && !readyNow) setExpired(true);
    }, 10000);

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!ready) return; // button is inert until the link is verified — no misleading errors
    if (password.length < 6) {
      setError('Please use at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Those passwords do not match. Please try again.');
      return;
    }
    setSaving(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw updateErr;
      router.push('/admin');
    } catch (err: any) {
      setError(err?.message || 'Could not save your new password. Please try again.');
      setSaving(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Password recovery"
      title="Choose a new password."
      intro="Your reset link has brought you back safely. Choose a password you’ll recognise, then return to the portal."
    >
      <form onSubmit={handleSave} className="auth-view space-y-5">
        <div className="flex items-start gap-3 rounded-xl border border-forest-900/10 bg-white/70 px-4 py-3.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-forest-900 text-gold-300">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-forest-800/80">
            <span className="font-semibold text-forest-950">One quick step.</span> Saving signs you in
            immediately — there’s no need to remember the old password.
          </p>
        </div>

        {error && <AuthAlert message={error} />}

        {!ready && expired && (
          <div role="alert" className="auth-view rounded-xl border border-gold-500/30 bg-gold-50 px-4 py-3.5">
            <p className="text-sm leading-relaxed text-gold-800">
              This reset link may have expired or already been used. Return to login, tap
              “Forgot password?”, and we’ll send a fresh link.
            </p>
          </div>
        )}

        <AuthField label="New password">
          <PasswordInput
            id="new-password"
            value={password}
            onChange={setPassword}
            placeholder="At least 6 characters"
            autoComplete="new-password"
            minLength={6}
            show={showPassword}
            onToggle={() => setShowPassword((value) => !value)}
            disabled={!ready}
          />
        </AuthField>

        <AuthField label="Confirm new password">
          <PasswordInput
            id="confirm-password"
            value={confirm}
            onChange={setConfirm}
            placeholder="Type it again"
            autoComplete="new-password"
            minLength={6}
            show={showPassword}
            onToggle={() => setShowPassword((value) => !value)}
            disabled={!ready}
          />
        </AuthField>

        <AuthSubmit loading={saving} loadingLabel="Saving your password…">
          {ready ? (
            <>
              Save password & enter portal
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Waiting for your reset link…
            </>
          )}
        </AuthSubmit>

        <div className="pt-1 text-center">
          <Link
            href="/admin/login"
            className="group inline-flex items-center gap-1.5 text-[13px] font-semibold text-forest-800 transition-colors hover:text-forest-950"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-translate-x-0.5" aria-hidden="true" />
            Back to sign in
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
