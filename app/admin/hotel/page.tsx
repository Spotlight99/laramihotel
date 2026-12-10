'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Phone as PhoneIcon,
  Mail,
  MapPin,
  MessageSquare,
  CheckCircle2,
  Star,
  Globe,
  Palette,
  ShieldAlert,
} from 'lucide-react';
import clsx from 'clsx';
import { adminAPI } from '@/lib/admin-api';
import { PageHeader, FormSkeleton, ErrorNote } from '@/components/admin/ui';

interface HotelInfo {
  id?: number;
  name: string;
  address: string;
  phone: string;
  email: string;
  manager_whatsapp: string;
  description: string;
  star_rating: number;
  property_type: string;
  website: string;
  country: string;
  payment_template: string;
  brand_color: string;
}

const EMPTY: HotelInfo = {
  name: '',
  address: '',
  phone: '',
  email: '',
  manager_whatsapp: '',
  description: '',
  star_rating: 4,
  property_type: 'Hotel',
  website: '',
  country: 'Nigeria',
  payment_template: '',
  brand_color: '#C8A96A',
};

const PROPERTY_TYPES = ['Hotel', 'Boutique Hotel', 'Resort', 'Guest House', 'Motel'];
const COUNTRIES = [
  'Nigeria', 'Ghana', 'Kenya', 'South Africa', 'United Kingdom', 'United States',
];
const BRAND_SWATCHES = ['#C8A96A', '#0F172A', '#10B981', '#3B82F6', '#8B5CF6', '#EF4444'];

const fieldCls =
  'w-full rounded-xl border border-slate-200 bg-white py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 transition-all focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/30';

function Section({
  title,
  hint,
  icon: Icon,
  children,
  danger,
}: {
  title: string;
  hint: string;
  icon: React.ElementType;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <div
      className={clsx(
        'overflow-hidden rounded-2xl border bg-white shadow-sm',
        danger ? 'border-red-100' : 'border-slate-100'
      )}
    >
      <div
        className={clsx(
          'flex items-center justify-between border-b px-6 py-4',
          danger ? 'border-red-100' : 'border-slate-100'
        )}
      >
        <div>
          <h3
            className={clsx(
              'text-sm font-semibold',
              danger ? 'text-red-600' : 'text-[#0F172A]'
            )}
          >
            {title}
          </h3>
          <p className={clsx('mt-0.5 text-xs', danger ? 'text-red-400' : 'text-slate-400')}>
            {hint}
          </p>
        </div>
        <Icon className={clsx('h-4 w-4', danger ? 'text-red-300' : 'text-slate-300')} />
      </div>
      <div className="space-y-4 p-6">{children}</div>
    </div>
  );
}

function SaveButton({
  saving,
  saved,
  onClick,
  disabled,
}: {
  saving: boolean;
  saved: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={saving || disabled}
      className={clsx(
        'flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all disabled:opacity-60',
        saved
          ? 'bg-emerald-500 text-white'
          : 'bg-[#C8A96A] text-[#0F172A] hover:bg-[#B8994A]'
      )}
    >
      {saved ? (
        <>
          <CheckCircle2 className="h-3.5 w-3.5" /> Saved
        </>
      ) : saving ? (
        'Saving…'
      ) : (
        'Save Changes'
      )}
    </button>
  );
}

export default function HotelInfoPage() {
  const [hotelInfo, setHotelInfo] = useState<HotelInfo>(EMPTY);
  const [totalRooms, setTotalRooms] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [savedSection, setSavedSection] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [data, rooms] = await Promise.all([
          adminAPI.getHotelInfo(),
          adminAPI.getRooms().catch(() => null),
        ]);
        const hotel = Array.isArray(data) && data.length > 0 ? data[0] : data;
        setHotelInfo({ ...EMPTY, ...hotel });
        if (rooms) {
          setTotalRooms(
            typeof rooms.count === 'number'
              ? rooms.count
              : Array.isArray(rooms)
                ? rooms.length
                : rooms.results?.length ?? null
          );
        }
      } catch (err: any) {
        setError(err?.message || 'Failed to load hotel information');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const update = (patch: Partial<HotelInfo>) => {
    setHotelInfo((prev) => ({ ...prev, ...patch }));
    setSavedSection(null);
  };

  const save = async (section: string, fields: (keyof HotelInfo)[]) => {
    setSavingSection(section);
    setSavedSection(null);
    setError(null);
    try {
      const payload: Record<string, unknown> = {};
      fields.forEach((f) => {
        payload[f] = hotelInfo[f];
      });
      const data = await adminAPI.updateHotelInfo(payload);
      const hotel = Array.isArray(data) && data.length > 0 ? data[0] : data;
      setHotelInfo((prev) => ({ ...prev, ...hotel }));
      setSavedSection(section);
      setTimeout(() => setSavedSection((s) => (s === section ? null : s)), 3000);
    } catch (err: any) {
      setError(err?.message || 'Failed to save hotel information');
    } finally {
      setSavingSection(null);
    }
  };

  const starLabel = useMemo(
    () => `${hotelInfo.star_rating}-Star Property`,
    [hotelInfo.star_rating]
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Hotel Information"
          subtitle="Manage your property's contact details and general information"
        />
        <div className="rounded-2xl border border-slate-100 bg-white shadow-sm">
          <FormSkeleton label="Loading hotel information" />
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

      {/* 1. Hotel Profile */}
      <Section title="Hotel Profile" hint="General information about your property" icon={Building2}>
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

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#334155]">Description</label>
          <textarea
            rows={3}
            value={hotelInfo.description}
            onChange={(e) => update({ description: e.target.value })}
            placeholder="A premium hospitality experience in the heart of Port Harcourt…"
            className={clsx(fieldCls, 'resize-none px-3.5')}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#334155]">Star Rating</label>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => update({ star_rating: n })}
                aria-label={`${n} star`}
              >
                <Star
                  className={clsx(
                    'h-6 w-6 transition-colors',
                    n <= hotelInfo.star_rating
                      ? 'fill-[#C8A96A] text-[#C8A96A]'
                      : 'text-slate-300'
                  )}
                />
              </button>
            ))}
            <span className="ml-2 text-sm text-slate-400">{starLabel}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#334155]">Property Type</label>
            <select
              value={hotelInfo.property_type}
              onChange={(e) => update({ property_type: e.target.value })}
              className={clsx(fieldCls, 'px-3.5')}
            >
              {PROPERTY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#334155]">Total Rooms</label>
            <input
              value={totalRooms ?? '—'}
              readOnly
              disabled
              className={clsx(fieldCls, 'cursor-not-allowed bg-slate-50 px-3.5 text-slate-500')}
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <SaveButton
            saving={savingSection === 'profile'}
            saved={savedSection === 'profile'}
            onClick={() =>
              save('profile', ['name', 'description', 'star_rating', 'property_type'])
            }
          />
        </div>
      </Section>

      {/* 2. Contact Information */}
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

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#334155]">Website</label>
            <div className="relative">
              <Globe className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={hotelInfo.website}
                onChange={(e) => update({ website: e.target.value })}
                placeholder="https://kelvinahotel.com"
                className={clsx(fieldCls, 'pl-10 pr-3.5')}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-[#334155]">Country</label>
            <select
              value={hotelInfo.country}
              onChange={(e) => update({ country: e.target.value })}
              className={clsx(fieldCls, 'px-3.5')}
            >
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <SaveButton
            saving={savingSection === 'contact'}
            saved={savedSection === 'contact'}
            onClick={() =>
              save('contact', ['address', 'phone', 'email', 'website', 'country'])
            }
          />
        </div>
      </Section>

      {/* 3. WhatsApp */}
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

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-[#334155]">
            Payment Link Message Template
          </label>
          <input
            value={hotelInfo.payment_template}
            onChange={(e) => update({ payment_template: e.target.value })}
            placeholder="Hello! Please use this link to complete your booking payment: {payment_link}"
            className={clsx(fieldCls, 'px-3.5')}
          />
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

        <div className="flex justify-end pt-2">
          <SaveButton
            saving={savingSection === 'whatsapp'}
            saved={savedSection === 'whatsapp'}
            onClick={() => save('whatsapp', ['manager_whatsapp', 'payment_template'])}
          />
        </div>
      </Section>

      {/* 4. Brand Assets */}
      <Section title="Brand Assets" hint="Hotel branding" icon={Palette}>
        <div>
          <label className="mb-3 block text-sm font-medium text-[#334155]">Brand Color</label>
          <div className="flex flex-wrap items-center gap-3">
            {BRAND_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => update({ brand_color: c })}
                aria-label={`Brand color ${c}`}
                className={clsx(
                  'h-8 w-8 rounded-full border-2 border-white transition-all',
                  hotelInfo.brand_color.toLowerCase() === c.toLowerCase()
                    ? 'ring-2 ring-[#C8A96A]'
                    : 'ring-2 ring-transparent hover:ring-slate-300'
                )}
                style={{ backgroundColor: c }}
              />
            ))}
            <div className="ml-2 flex items-center gap-2">
              <span className="text-xs text-slate-400">or</span>
              <input
                value={hotelInfo.brand_color}
                onChange={(e) => update({ brand_color: e.target.value })}
                className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/30"
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Logo upload will be enabled once hotel media storage is wired up.
          </p>
        </div>

        <div className="flex justify-end pt-2">
          <SaveButton
            saving={savingSection === 'brand'}
            saved={savedSection === 'brand'}
            onClick={() => save('brand', ['brand_color'])}
          />
        </div>
      </Section>

      {/* 5. Danger Zone */}
      <Section
        title="Danger Zone"
        hint="Irreversible actions — proceed with caution"
        icon={ShieldAlert}
        danger
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-[#0F172A]">Reset All Data</p>
            <p className="mt-0.5 text-xs text-slate-400">
              Wipe all rooms, bookings, and hotel data
            </p>
          </div>
          <button
            type="button"
            disabled
            title="Not enabled — requires an explicit, confirmed backend action"
            className="cursor-not-allowed rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-300"
          >
            Reset
          </button>
        </div>
        <p className="text-xs text-slate-400">
          Disabled on purpose: bulk data deletion is not exposed from the admin UI.
        </p>
      </Section>
    </div>
  );
}
