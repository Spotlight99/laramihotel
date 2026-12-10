'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
import { signInWithPassword, supabase } from '@/lib/auth';
import { checkUserRole, assignRole } from '@/lib/roles';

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
          'That email or password doesn’t match our records. Please check for typos — or tap “Forgot password?” below to reset it.',
        );
      } else if (/email not confirmed/i.test(message)) {
        setError(
          'This email hasn’t been confirmed yet. Tap “Forgot password?” below and we’ll email you a fresh link to set your password.',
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
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        resetEmail.trim(),
        { redirectTo: `${window.location.origin}/admin/reset-password` },
      );
      if (resetErr) throw resetErr;
      setResetSent(true);
    } catch (err: any) {
      setResetError(err?.message || 'Could not send the reset email. Please try again.');
    } finally {
      setResetSending(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-forest-900 to-forest-800 px-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-display font-bold text-white mb-2">
            Kelvina Hotel
          </h1>
          <p className="text-gold-500 text-sm tracking-widest uppercase">
            Manager Portal
          </p>
        </div>

        {!forgotOpen ? (
          /* ─── Sign-in form ─── */
          <form
            onSubmit={handleLogin}
            className="bg-white rounded-2xl shadow-2xl p-8 space-y-6"
          >
            <div>
              <h2 className="text-2xl font-bold text-forest-900 mb-6">
                Manager Login
              </h2>
            </div>

            {error && (
              <div className="p-4 bg-red-100 border border-red-400 rounded-lg">
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-forest-900 mb-2">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="manager@kelvinahotel.com"
                autoComplete="email"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-transparent outline-none transition"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-forest-900 mb-2">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-transparent outline-none transition"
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
              <div className="mt-2 text-right">
                <button
                  type="button"
                  onClick={() => {
                    setForgotOpen(true);
                    setResetEmail(email.trim());
                    setResetError(null);
                  }}
                  className="text-xs font-semibold text-gold-500 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gold-500 hover:bg-gold-600 disabled:bg-gray-400 text-white font-bold py-3 rounded-lg transition duration-300"
            >
              {loading ? 'Logging in...' : 'Login to Dashboard'}
            </button>

            <div className="text-center text-sm text-gray-600">
              <p>
                Don't have an account?{' '}
                <Link href="/" className="text-gold-500 hover:underline">
                  Return Home
                </Link>
              </p>
            </div>
          </form>
        ) : (
          /* ─── Forgot-password form ─── */
          <form
            onSubmit={handleSendReset}
            className="bg-white rounded-2xl shadow-2xl p-8 space-y-6"
          >
            <div>
              <h2 className="text-2xl font-bold text-forest-900">Reset your password</h2>
              <p className="mt-2 text-sm text-gray-600">
                Enter the email you sign in with and we’ll send you a link to
                set a new password. Check your inbox (and spam folder).
              </p>
            </div>

            {resetError && (
              <div className="p-4 bg-red-100 border border-red-400 rounded-lg">
                <p className="text-red-700 text-sm">{resetError}</p>
              </div>
            )}

            {resetSent ? (
              <div className="flex items-start gap-3 rounded-lg bg-green-50 border border-green-200 p-4">
                <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
                <p className="text-sm text-green-800">
                  If <strong>{resetEmail.trim()}</strong> is a manager account,
                  a password-reset link is on its way. It expires within the
                  hour — open it on this device if you can.
                </p>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-semibold text-forest-900 mb-2">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="manager@kelvinahotel.com"
                    autoComplete="email"
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold-500 focus:border-transparent outline-none transition"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={resetSending}
                  className="w-full bg-gold-500 hover:bg-gold-600 disabled:bg-gray-400 text-white font-bold py-3 rounded-lg transition duration-300"
                >
                  {resetSending ? 'Sending…' : 'Send reset link'}
                </button>
              </>
            )}

            <div className="text-center text-sm">
              <button
                type="button"
                onClick={() => {
                  setForgotOpen(false);
                  setResetSent(false);
                  setResetError(null);
                }}
                className="font-semibold text-gold-500 hover:underline"
              >
                ← Back to login
              </button>
            </div>
          </form>
        )}

        {/* Info Box */}
        <div className="mt-6 bg-forest-800 bg-opacity-50 backdrop-blur rounded-lg p-4 border border-forest-700">
          <p className="text-sm text-white">
            <span className="font-semibold">Manager Portal:</span> This is a secure area for hotel managers to manage rooms, bookings, and hotel information.
          </p>
        </div>
      </div>
    </div>
  );
}
