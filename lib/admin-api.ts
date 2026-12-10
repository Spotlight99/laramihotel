import { getAccessToken } from './auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

interface FetchOptions extends RequestInit {
  skipAuth?: boolean;
  skipContentType?: boolean;
}

/** Thrown when the manager session has expired or is missing (401/403). */
export class SessionExpiredError extends Error {
  constructor() {
    super('Your session has expired. Please sign in again.');
    this.name = 'SessionExpiredError';
  }
}

/** Turn a DRF error body into one readable sentence. */
function friendlyMessage(data: any, status: number): string {
  if (typeof data === 'string' && data.trim()) return data;
  if (data && typeof data === 'object') {
    if (typeof data.detail === 'string') return data.detail;
    if (typeof data.error === 'string') return data.error;
    if (Array.isArray(data.non_field_errors) && data.non_field_errors.length) {
      return String(data.non_field_errors[0]);
    }
    // { field: ["msg", ...] } → "field: msg"
    const firstKey = Object.keys(data)[0];
    if (firstKey) {
      const v = data[firstKey];
      const msg = Array.isArray(v) ? v[0] : v;
      if (msg) return `${firstKey}: ${msg}`;
    }
  }
  return `Request failed (${status}). Please try again.`;
}

export const makeAuthenticatedRequest = async (
  endpoint: string,
  options: FetchOptions = {}
) => {
  const { skipAuth = false, skipContentType = false, ...fetchOptions } = options;

  const headers: Record<string, string> = {};

  // Add existing headers if they're a plain object
  if (fetchOptions.headers && typeof fetchOptions.headers === 'object' && !(fetchOptions.headers instanceof Headers)) {
    Object.assign(headers, fetchOptions.headers as Record<string, string>);
  }

  // Only set Content-Type if not skipped and not already set
  if (!skipContentType && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const token = await getAccessToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_URL}${endpoint}`;

  const response = await fetch(url, {
    ...fetchOptions,
    headers: headers as HeadersInit,
  });

  if (!response.ok) {
    const contentType = response.headers.get('content-type');
    let errorData: any = null;

    try {
      if (contentType?.includes('application/json')) {
        errorData = await response.json();
      } else {
        errorData = await response.text();
      }
    } catch (e) {
      errorData = `HTTP ${response.status}`;
    }

    // Expired / missing session: show a clear message, not raw {"detail":...}.
    if (response.status === 401 || response.status === 403) {
      throw new SessionExpiredError();
    }

    throw new Error(friendlyMessage(errorData, response.status));
  }

  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    return response.json();
  }
  return response;
};

// Follow DRF pagination links until every page is collected.
const fetchAllPages = async (endpoint: string): Promise<any[]> => {
  const items: any[] = [];
  let next: string | null = endpoint;
  while (next) {
    const data: any = await makeAuthenticatedRequest(next);
    if (Array.isArray(data)) {
      items.push(...data);
      next = null;
    } else {
      items.push(...(data.results ?? []));
      next = data.next ?? null;
    }
  }
  return items;
};

export const adminAPI = {
  // Bookings
  getBookings: () => makeAuthenticatedRequest('/admin/bookings/'),
  getAllBookings: () => fetchAllPages('/admin/bookings/'),
  getBookingStats: () => makeAuthenticatedRequest('/admin/bookings/statistics/'),
  confirmBooking: (id: number) =>
    makeAuthenticatedRequest(`/admin/bookings/${id}/confirm_booking/`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    }),
  checkInGuest: (id: number) =>
    makeAuthenticatedRequest(`/admin/bookings/${id}/check_in_guest/`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    }),
  checkoutGuest: (id: number) =>
    makeAuthenticatedRequest(`/admin/bookings/${id}/checkout_guest/`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    }),
  markPaid: (id: number, payment_status: string, amount_paid?: number) =>
    makeAuthenticatedRequest(`/admin/bookings/${id}/mark_paid/`, {
      method: 'PATCH',
      body: JSON.stringify({ payment_status, ...(amount_paid != null ? { amount_paid } : {}) }),
    }),
  cancelBooking: (id: number) =>
    makeAuthenticatedRequest(`/admin/bookings/${id}/cancel_booking/`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    }),

  // Rooms
  getRooms: () => makeAuthenticatedRequest('/admin/rooms/'),
  getAllRooms: () => fetchAllPages('/admin/rooms/'),
  createRoom: (data: any) =>
    makeAuthenticatedRequest('/admin/rooms/', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateRoom: (id: number, data: any) =>
    makeAuthenticatedRequest(`/admin/rooms/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteRoom: (id: number) =>
    makeAuthenticatedRequest(`/admin/rooms/${id}/`, {
      method: 'DELETE',
    }),
  uploadImage: (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return makeAuthenticatedRequest('/admin/rooms/upload_image/', {
      method: 'POST',
      body: formData,
      skipContentType: true, // Let browser set Content-Type with boundary
    });
  },

  // Hotel Info
  getHotelInfo: () => makeAuthenticatedRequest('/admin/hotel/'),
  updateHotelInfo: (data: any) => {
    return makeAuthenticatedRequest('/admin/hotel/update_info/', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  // Manager history (audit log) — full, filterable, paginated.
  getActivity: (filters: AuditFilters = {}) =>
    makeAuthenticatedRequest(`/admin/activity/?${auditQuery(filters)}`),

  // The signed-in manager's own account settings.
  getAccount: () => makeAuthenticatedRequest('/admin/account/'),
  updateAccountName: (display_name: string) =>
    makeAuthenticatedRequest('/admin/account/', {
      method: 'PATCH',
      body: JSON.stringify({ display_name }),
    }),
}

// One row of the manager history (bank-history style audit log).
export interface AuditEntry {
  id: number;
  actor_user_id: string;
  actor_name: string;
  actor_email: string;
  actor_type: 'manager' | 'guest' | 'system';
  category: 'booking' | 'payment' | 'room' | 'hotel' | 'account';
  action: 'created' | 'updated' | 'deleted';
  event: string;
  object_type: string;
  object_id: string;
  summary: string;
  changes: Record<string, { old: string | null; new: string | null }>;
  created_at: string;
  actor_display: string;
}

export interface AuditPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: AuditEntry[];
}

export interface AuditFilters {
  category?: string;
  actor_type?: string;
  q?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
}

function auditQuery(filters: AuditFilters): string {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.actor_type) params.set('actor_type', filters.actor_type);
  if (filters.q) params.set('q', filters.q);
  if (filters.date_from) params.set('date_from', filters.date_from);
  if (filters.date_to) params.set('date_to', filters.date_to);
  params.set('page', String(filters.page || 1));
  params.set('page_size', String(filters.page_size || 25));
  return params.toString();
}

// The signed-in manager's own account (display name shown across the portal).
export interface ManagerAccount {
  id: string;
  email: string;
  display_name: string;
}
