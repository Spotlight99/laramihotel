'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  LayoutList,
  LayoutGrid,
  Pencil,
  Trash2,
  BedDouble,
  Users,
  X,
  Upload,
  Loader2,
} from 'lucide-react';
import { adminAPI } from '@/lib/admin-api';
import { compressImage } from '@/lib/imageUtils';
import {
  RoomStatusBadge,
  PageHeader,
  TableSkeleton,
  ErrorNote,
  EmptyState,
  naira,
} from '@/components/admin/ui';

interface Room {
  id: number;
  room_number: string;
  room_type: string;
  price_per_night: string | number;
  half_day_price: string | number | null;
  short_rest_price: string | number | null;
  capacity: number;
  status: string;
  amenities: string[] | string;
  description: string;
  image_url: string;
}

const ROOM_TYPES = ['STANDARD', 'DELUXE', 'EXECUTIVE', 'SUITE', 'STUDIO'];
const ROOM_STATUSES = ['AVAILABLE', 'RESERVED', 'OCCUPIED', 'MAINTENANCE'];
const STATUS_FILTERS = ['All', 'Available', 'Reserved', 'Occupied', 'Maintenance'];

const EMPTY_FORM = {
  room_number: '',
  room_type: 'STANDARD',
  price_per_night: '',
  half_day_price: '',
  short_rest_price: '',
  capacity: '2',
  status: 'AVAILABLE',
  amenities: '',
  description: '',
};

export default function RoomsManagement() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [view, setView] = useState<'table' | 'grid'>('table');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  useEffect(() => {
    fetchRooms();
  }, []);

  const flash = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 3000);
  };

  const fetchRooms = async () => {
    try {
      const data = await adminAPI.getRooms();
      setRooms(data.results ?? data);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load rooms');
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    return rooms.filter((r) => {
      const matchType = typeFilter === 'All' || r.room_type === typeFilter;
      const matchStatus =
        statusFilter === 'All' || (r.status || '').toUpperCase() === statusFilter.toUpperCase();
      const q = search.toLowerCase();
      const matchSearch =
        !q || r.room_number.toLowerCase().includes(q) || r.room_type.toLowerCase().includes(q);
      return matchType && matchStatus && matchSearch;
    });
  }, [rooms, typeFilter, statusFilter, search]);

  const counts = useMemo(() => {
    const c = (s: string) => rooms.filter((r) => (r.status || '').toUpperCase() === s).length;
    return {
      total: rooms.length,
      available: c('AVAILABLE'),
      occupied: c('OCCUPIED'),
      reserved: c('RESERVED'),
      maintenance: c('MAINTENANCE'),
    };
  }, [rooms]);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setEditingId(null);
    setImageFile(null);
    setDrawerOpen(true);
  };

  const openEdit = (room: Room) => {
    setForm({
      room_number: room.room_number,
      room_type: room.room_type,
      price_per_night: String(room.price_per_night),
      half_day_price: room.half_day_price != null ? String(room.half_day_price) : '',
      short_rest_price: room.short_rest_price != null ? String(room.short_rest_price) : '',
      capacity: String(room.capacity),
      status: room.status,
      amenities: Array.isArray(room.amenities) ? room.amenities.join(', ') : room.amenities || '',
      description: room.description || '',
    });
    setEditingId(room.id);
    setImageFile(null);
    setDrawerOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // The submit button is an onClick handler, not a native form submit, so the
    // inputs' `required` attributes never run. Validate here instead of letting
    // parseFloat('') become NaN and reach the API as null.
    const roomNumber = form.room_number.trim();
    const price = parseFloat(form.price_per_night);
    const capacity = parseInt(form.capacity, 10);
    const halfDay = form.half_day_price.trim() === '' ? null : parseFloat(form.half_day_price);
    const shortRest = form.short_rest_price.trim() === '' ? null : parseFloat(form.short_rest_price);
    if (!roomNumber) return setError('Enter a room number.');
    if (!Number.isFinite(price) || price <= 0) return setError('Enter a nightly rate greater than zero.');
    if (!Number.isFinite(capacity) || capacity < 1) return setError('Enter a capacity of at least 1 guest.');
    if (halfDay !== null && (!Number.isFinite(halfDay) || halfDay <= 0)) return setError('Half-day rate must be greater than zero, or leave it blank.');
    if (shortRest !== null && (!Number.isFinite(shortRest) || shortRest <= 0)) return setError('Short-rest rate must be greater than zero, or leave it blank.');

    setSubmitting(true);
    try {
      const payload: any = {
        room_number: roomNumber,
        room_type: form.room_type,
        price_per_night: price,
        half_day_price: halfDay,
        short_rest_price: shortRest,
        capacity,
        status: form.status,
        amenities: form.amenities.trim(),
        description: form.description.trim(),
      };

      if (imageFile) {
        const optimized = await compressImage(imageFile);
        const upload = await adminAPI.uploadImage(optimized);
        if (!upload?.url) throw new Error('Image upload did not return a URL');
        payload.image_url = upload.url;
      }

      if (editingId) {
        await adminAPI.updateRoom(editingId, payload);
        flash('Room updated successfully');
      } else {
        await adminAPI.createRoom(payload);
        flash('Room created successfully');
      }

      setDrawerOpen(false);
      await fetchRooms();
    } catch (err: any) {
      setError(err?.message || 'Failed to save room');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (deleteId == null) return;
    try {
      await adminAPI.deleteRoom(deleteId);
      setDeleteId(null);
      flash('Room deleted');
      await fetchRooms();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete room');
      setDeleteId(null);
    }
  };

  const imageSrc = (room: Room) => room.image_url || null;

  if (loading) return <TableSkeleton label="Loading rooms" />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Room Management"
        subtitle="Create, edit and track every room in the hotel"
        action={
          <button
            onClick={openCreate}
            className="flex items-center gap-2 rounded-xl bg-[#C8A96A] px-4 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#B8994A]"
          >
            <Plus className="h-4 w-4" />
            Add Room
          </button>
        }
      />

      {error && <ErrorNote message={error} />}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {['All', ...ROOM_TYPES].map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                typeFilter === t
                  ? 'bg-[#0F172A] text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {t === 'All' ? 'All' : t.charAt(0) + t.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rooms…"
              className="w-44 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/30"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 focus:border-[#C8A96A] focus:outline-none"
          >
            {STATUS_FILTERS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <div className="flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white">
            <button
              onClick={() => setView('table')}
              className={`p-2 transition-colors ${view === 'table' ? 'bg-[#0F172A] text-white' : 'text-slate-400 hover:text-slate-600'}`}
            >
              <LayoutList className="h-4 w-4" />
            </button>
            <button
              onClick={() => setView('grid')}
              className={`p-2 transition-colors ${view === 'grid' ? 'bg-[#0F172A] text-white' : 'text-slate-400 hover:text-slate-600'}`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Summary strip */}
      <div className="flex flex-wrap gap-6 text-sm">
        {[
          { label: 'Total', val: counts.total, color: 'text-[#0F172A]' },
          { label: 'Available', val: counts.available, color: 'text-emerald-600' },
          { label: 'Occupied', val: counts.occupied, color: 'text-slate-600' },
          { label: 'Reserved', val: counts.reserved, color: 'text-amber-600' },
          { label: 'Maintenance', val: counts.maintenance, color: 'text-orange-600' },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400">{s.label}</span>
            <span className={`font-semibold ${s.color}`}>{s.val}</span>
          </div>
        ))}
      </div>

      {/* Table view */}
      {view === 'table' && (
        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-100">
                  {['Room #', 'Type', 'Capacity', 'Rate / Night', 'Status', 'Actions'].map((h) => (
                    <th
                      key={h}
                      className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((room, i) => (
                  <tr
                    key={room.id}
                    className={`group border-b border-slate-50 transition-colors hover:bg-slate-50/70 ${i === filtered.length - 1 ? 'border-none' : ''}`}
                  >
                    <td className="px-5 py-4">
                      <span className="text-sm font-semibold text-[#0F172A]">{room.room_number}</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="text-sm text-[#334155]">
                        {room.room_type.charAt(0) + room.room_type.slice(1).toLowerCase()}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="text-sm text-slate-500">{room.capacity} guests</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {naira(room.price_per_night)}
                      </span>
                      {(room.half_day_price != null || room.short_rest_price != null) && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {[
                            room.half_day_price != null ? `Half day ${naira(room.half_day_price)}` : null,
                            room.short_rest_price != null ? `Short rest ${naira(room.short_rest_price)}` : null,
                          ].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <RoomStatusBadge status={room.status} />
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                        <button
                          onClick={() => openEdit(room)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 transition-colors hover:bg-slate-200"
                        >
                          <Pencil className="h-3.5 w-3.5 text-slate-500" />
                        </button>
                        <button
                          onClick={() => setDeleteId(room.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-50 transition-colors hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-400" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length === 0 && (
            <EmptyState title="No rooms match your filters" hint="Try clearing the filters above." />
          )}
        </div>
      )}

      {/* Grid view */}
      {view === 'grid' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((room) => (
            <div
              key={room.id}
              className="group overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="relative h-40 overflow-hidden bg-slate-100">
                {imageSrc(room) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageSrc(room)!}
                    alt={`Room ${room.room_number}`}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <BedDouble className="h-8 w-8 text-slate-300" />
                  </div>
                )}
                <div className="absolute left-2.5 top-2.5">
                  <RoomStatusBadge status={room.status} />
                </div>
                <div className="absolute right-2.5 top-2.5 flex gap-1 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100">
                  <button
                    onClick={() => openEdit(room)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 shadow-sm backdrop-blur-sm hover:bg-white"
                  >
                    <Pencil className="h-3 w-3 text-slate-600" />
                  </button>
                  <button
                    onClick={() => setDeleteId(room.id)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 shadow-sm backdrop-blur-sm hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3 text-red-400" />
                  </button>
                </div>
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">Room {room.room_number}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {room.room_type.charAt(0) + room.room_type.slice(1).toLowerCase()}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-[#C8A96A]">
                    {naira(room.price_per_night)}
                    <span className="text-[10px] font-normal text-slate-400">/night</span>
                  </p>
                </div>
                <div className="mt-2 flex items-center gap-1 text-xs text-slate-400">
                  <Users className="h-3 w-3" />
                  <span>{room.capacity} guests max</span>
                </div>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="col-span-full">
              <EmptyState title="No rooms match your filters" />
            </div>
          )}
        </div>
      )}

      {/* Add / edit drawer */}
      {drawerOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30" onClick={() => setDrawerOpen(false)} />
          <div className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-slate-100 bg-white shadow-2xl sm:w-[440px]">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">
                  {editingId ? 'Edit Room' : 'Add New Room'}
                </p>
                <p className="text-xs text-slate-400">
                  {editingId ? 'Update the room details' : 'Fill in the details to create a room'}
                </p>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200"
              >
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Room Number <span className="text-red-400">*</span>
                  </label>
                  <input
                    required
                    value={form.room_number}
                    onChange={(e) => setForm({ ...form, room_number: e.target.value })}
                    placeholder="e.g. 101"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/25"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Room Type <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={form.room_type}
                    onChange={(e) => setForm({ ...form, room_type: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#C8A96A] focus:outline-none"
                  >
                    {ROOM_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t.charAt(0) + t.slice(1).toLowerCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Price / Night (₦) <span className="text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="500"
                    value={form.price_per_night}
                    onChange={(e) => setForm({ ...form, price_per_night: e.target.value })}
                    placeholder="e.g. 25000"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/25"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Half-day rate (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={form.half_day_price}
                    onChange={(e) => setForm({ ...form, half_day_price: e.target.value })}
                    placeholder="Blank if not offered"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/25"
                  />
                  <p className="text-xs text-slate-400">4-hour stay, same day</p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Short-rest rate (₦)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={form.short_rest_price}
                    onChange={(e) => setForm({ ...form, short_rest_price: e.target.value })}
                    placeholder="Blank if not offered"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/25"
                  />
                  <p className="text-xs text-slate-400">Short rest, same day</p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Capacity <span className="text-red-400">*</span>
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/25"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#C8A96A] focus:outline-none"
                >
                  {ROOM_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0) + s.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">Amenities</label>
                <input
                  value={form.amenities}
                  onChange={(e) => setForm({ ...form, amenities: e.target.value })}
                  placeholder="WiFi, AC, Smart TV, Work Desk"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/25"
                />
                <p className="text-xs text-slate-400">Comma-separated</p>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe the room…"
                  className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#C8A96A] focus:outline-none focus:ring-2 focus:ring-[#C8A96A]/25"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">Room Image</label>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-slate-200 p-4 text-sm text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50">
                  <Upload className="h-4 w-4 text-slate-400" />
                  {imageFile ? imageFile.name : 'Choose an image (max 20MB)'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
            </form>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="flex items-center gap-2 rounded-xl bg-[#C8A96A] px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#B8994A] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingId ? 'Save Changes' : 'Create Room'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Delete confirm */}
      {deleteId != null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-red-50">
              <Trash2 className="h-5 w-5 text-red-400" />
            </div>
            <h3 className="mb-1 text-base font-semibold text-[#0F172A]">Delete Room</h3>
            <p className="mb-5 text-sm text-slate-500">
              Are you sure you want to delete this room? This action cannot be undone.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setDeleteId(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="flex-1 rounded-xl bg-red-500 py-2.5 text-sm font-medium text-white hover:bg-red-600"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
