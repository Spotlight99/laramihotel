'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { supabase } from '@/lib/auth';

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

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (cancelled) return;
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
        setReady(true);
        setExpired(false);
      }
    });

    // Fallback: an existing session from the recovery link.
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session) setReady(true);
    });

    const timer = window.setTimeout(() => {
      if (!cancelled) setExpired((prev) => prev || !ready);
    }, 6000);

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-forest-900 to-forest-800 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-display font-bold text-white mb-2">Kelvina Hotel</h1>
          <p className="text-gold-500 text-sm tracking-widest uppercase">Manager Portal</p>
        </div>

        <form onSubmit={handleSave} className="bg-white rounded-2xl shadow-2xl p-8 space-y-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gold-500/15 text-gold-500">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-2xl font-bold text-forest-900">Set a new password</h2>
              <p className="text-xs text-gray-500">You’ll be signed in straight after saving.</p>
            </div>
          </div>

          {error && (
            <div className="p-4 bg-red-100 border border-red-400 rounded-lg">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          {!ready && expired && (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-lg">
              <p className="text-amber-800 text-sm">
                This reset link may have expired or already been used. Go back
                to login and tap “Forgot password?” to get a fresh one.
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-forest-900 mb-2">New password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete="new-password"
                minLength={6}
                disabled={!ready}
                className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-transparent outline-none transition disabled:bg-gray-100"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex items-center px-3.5 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-forest-900 mb-2">Confirm new password</label>
            <input
              type={showPassword ? 'text' : 'password'}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Type it again"
              autoComplete="new-password"
              minLength={6}
              disabled={!ready}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-transparent outline-none transition disabled:bg-gray-100"
              required
            />
          </div>

          <button
            type="submit"
            disabled={!ready || saving}
            className="w-full bg-gold-500 hover:bg-gold-600 disabled:bg-gray-400 text-white font-bold py-3 rounded-lg transition duration-300"
          >
            {saving ? 'Saving…' : ready ? 'Save password & enter portal' : 'Waiting for your reset link…'}
          </button>

          <div className="text-center text-sm">
            <Link href="/admin/login" className="font-semibold text-gold-500 hover:underline">
              ← Back to login
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
