'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, UserRound } from 'lucide-react';
import { adminAPI } from '@/lib/admin-api';
import { PageHeader, FormSkeleton, ErrorNote } from '@/components/admin/ui';

/**
 * Account Settings — for the signed-in manager only.
 *
 * The name set here is the one shown in the sidebar, the avatar menu and
 * every History row this manager produces, so colleagues (and guests'
 * records) always know who did what.
 */
export default function AccountSettingsPage() {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [savedName, setSavedName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const account = await adminAPI.getAccount();
        if (cancelled) return;
        setEmail(account?.email || '');
        setName(account?.display_name || '');
        setSavedName(account?.display_name || '');
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Could not load your account. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const dirty = name.trim() !== savedName.trim();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter your name.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const account = await adminAPI.updateAccountName(trimmed);
      setSavedName(account?.display_name || trimmed);
      setName(account?.display_name || trimmed);
      setNotice('Your name has been saved. It will appear in the History whenever you make a change.');
    } catch (err: any) {
      setError(err?.message || 'Could not save your name. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-xl space-y-5">
        <PageHeader title="Account Settings" subtitle="Your manager profile — the name guests and colleagues see next to your changes." />
        <FormSkeleton label="Loading your account" />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-5">
      <PageHeader
        title="Account Settings"
        subtitle="Your own manager profile. The name you set here is the one shown in the History whenever you confirm, check in, cancel or edit anything."
      />

      {error && <ErrorNote message={error} />}
      {notice && (
        <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          {notice}
        </p>
      )}

      <form
        onSubmit={save}
        className="space-y-5 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0F172A] text-sm font-semibold text-white">
            {(name.trim() || email || '?').trim()[0].toUpperCase()}
          </span>
          <div>
            <p className="text-sm font-semibold text-[#0F172A]">{name.trim() || 'Your name'}</p>
            <p className="text-xs text-slate-500">{email || 'Signed-in manager'}</p>
          </div>
        </div>

        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
            <UserRound className="h-3.5 w-3.5" /> Your display name
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Emmanuel Ihejirika"
            maxLength={255}
            autoComplete="name"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#C8A96A] focus:ring-2 focus:ring-[#C8A96A]/30"
          />
          <span className="mt-1.5 block text-xs text-slate-400">
            Shown in the sidebar, the avatar menu and every History entry you create.
          </span>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-slate-500">
            Email (sign-in)
          </span>
          <input
            type="email"
            value={email}
            readOnly
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
          />
          <span className="mt-1.5 block text-xs text-slate-400">
            This is how you sign in. It is kept here for reference and is not changed by the name above.
          </span>
        </label>

        <button
          type="submit"
          disabled={saving || !dirty}
          className="rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </div>
  );
}
