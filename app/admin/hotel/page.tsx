'use client';

import { useEffect, useState } from 'react';
import {
  Building2,
  Phone as PhoneIcon,
  Mail,
  MapPin,
  MessageSquare,
  CheckCircle2,
} from 'lucide-react';
import clsx from 'clsx';
import { adminAPI } from '@/lib/admin-api';
import { PageHeader, Spinner, ErrorNote } from '@/components/admin/ui';

interface HotelInfo {
  id?: number;
  name: string;
  address: string;
  phone: string;
  email: string;
  manager_whatsapp: string;
}

const EMPTY: HotelInfo = {
  name: '',
  address: '',
  phone: '',
  email: '',
  manager_whatsapp: '',
};

const fieldCls =
  'w-full rounded-xl border border-slate-200 bg-white py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 transition-all focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/30';

function Section({
  title,
  hint,
  icon: Icon,
  children,
}: {
  title: string;
  hint: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0F172A]">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-400">{hint}</p>
        </div>
        <Icon className="h-4 w-4 text-slate-300" />
      </div>
      <div className="space-y-4 p-6">{children}</div>
    </div>
  );
}

export default function HotelInfoPage() {
  const [hotelInfo, setHotelInfo] = useState<HotelInfo>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await adminAPI.getHotelInfo();
        const hotel = Array.isArray(data) && data.length > 0 ? data[0] : data;
        setHotelInfo({ ...EMPTY, ...hotel });
      } catch (err: any) {
        setError(err?.message || 'Failed to load hotel information');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const update = (patch: Partial<HotelInfo>) => {
    setHotelInfo((prev) => ({ ...prev, ...patch }));
    setSaved(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const data = await adminAPI.updateHotelInfo({
        name: hotelInfo.name,
        address: hotelInfo.address,
        phone: hotelInfo.phone,
        email: hotelInfo.email,
        manager_whatsapp: hotelInfo.manager_whatsapp,
      });
      const hotel = Array.isArray(data) && data.length > 0 ? data[0] : data;
      setHotelInfo((prev) => ({ ...prev, ...hotel }));
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      setError(err?.message || 'Failed to save hotel information');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Hotel Information"
          subtitle="Manage your property's contact details and general information"
        />
        <div className="rounded-2xl border border-slate-100 bg-white shadow-sm">
          <Spinner label="Loading hotel information…" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Hotel Information"
        subtitle="Manage your property's contact details and general information"
      />

      {error && <ErrorNote message={error} />}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Hotel Profile */}
        <Section
          title="Hotel Profile"
          hint="General information about your property"
          icon={Building2}
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#334155]">
              Hotel Name <span className="text-red-400">*</span>
            </label>
            <input
              required
              value={hotelInfo.name}
              onChange={(e) => update({ name: e.target.value })}
              className={clsx(fieldCls, 'px-3.5')}
            />
          </div>
        </Section>

        {/* Contact */}
        <Section
          title="Contact Information"
          hint="Displayed on booking confirmations and your website"
          icon={PhoneIcon}
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#334155]">
              Address <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <textarea
                required
                rows={2}
                value={hotelInfo.address}
                onChange={(e) => update({ address: e.target.value })}
                className={clsx(fieldCls, 'resize-none pl-10 pr-3.5')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[#334155]">
                Phone Number <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <PhoneIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  value={hotelInfo.phone}
                  onChange={(e) => update({ phone: e.target.value })}
                  className={clsx(fieldCls, 'pl-10 pr-3.5')}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-[#334155]">
                Email Address <span className="text-red-400">*</span>
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  required
                  type="email"
                  value={hotelInfo.email}
                  onChange={(e) => update({ email: e.target.value })}
                  className={clsx(fieldCls, 'pl-10 pr-3.5')}
                />
              </div>
            </div>
          </div>
        </Section>

        {/* WhatsApp */}
        <Section
          title="WhatsApp Configuration"
          hint="Used for payment links in booking confirmations"
          icon={MessageSquare}
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#334155]">
              WhatsApp Business Number <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <MessageSquare className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-500" />
              <input
                value={hotelInfo.manager_whatsapp}
                onChange={(e) => update({ manager_whatsapp: e.target.value })}
                placeholder="+2348012345678"
                className={clsx(fieldCls, 'pl-10 pr-3.5')}
              />
            </div>
            <p className="text-xs text-slate-400">Include country code — e.g. +2348012345678</p>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
            <p className="mb-1.5 text-xs font-semibold text-emerald-800">How it works</p>
            <ul className="space-y-1">
              {[
                'Guest completes a booking on your platform',
                'A payment link is generated automatically',
                'The link is sent to the guest via this WhatsApp number',
                'Guest completes payment and booking is confirmed',
              ].map((s) => (
                <li key={s} className="flex items-start gap-2 text-[11px] text-emerald-700">
                  <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-emerald-400" />
                  {s}
                </li>
              ))}
            </ul>
          </div>
        </Section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className={clsx(
              'flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all disabled:opacity-60',
              saved ? 'bg-emerald-500 text-white' : 'bg-[#C8A96A] text-[#0F172A] hover:bg-[#B8994A]'
            )}
          >
            {saved ? (
              <>
                <CheckCircle2 className="h-4 w-4" /> Saved
              </>
            ) : saving ? (
              'Saving…'
            ) : (
              'Save Changes'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
