// API Configuration - CRITICAL for frontend-backend communication
// This must match your deployed backend URL

// Environment hierarchy:
// 1. process.env.NEXT_PUBLIC_API_URL (set by Vercel or .env file)
// 2. Fallback to development default
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

// Validate API URL configuration on client startup
if (typeof window !== 'undefined') {
  const isProduction = process.env.NODE_ENV === 'production';
  const isLocalhost = API_BASE_URL.includes('localhost');
  
  // Warn if using localhost in production
  if (isProduction && isLocalhost) {
    console.warn('Using localhost in production. Set NEXT_PUBLIC_API_URL in Vercel Environment Variables.');
  }
}

/**
 * Custom error class for API validation errors
 * Stores the full error response data for structured error handling
 */
export class APIValidationError extends Error {
  constructor(
    public statusCode: number,
    public data: any
  ) {
    super('API Validation Error');
    this.name = 'APIValidationError';
  }
}

// Helper function to safely make API requests with error context
const makeRequest = async (url: string, options: RequestInit = {}) => {
  try {
    const response = await fetch(url, options);
    
    if (!response.ok) {
      const errorText = await response.text();
      let errorData: any = null;
      let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
      
      try {
        errorData = JSON.parse(errorText);
        errorMessage = errorData.detail || errorData.error || errorMessage;
      } catch {
        // errorText is not JSON, use as is
        if (errorText) errorMessage = errorText;
      }
      
      console.warn(`API Error: ${url}`, {
        status: response.status,
        message: errorMessage,
        data: errorData,
      });
      
      // Throw a validation error with the full response data
      throw new APIValidationError(response.status, errorData || { detail: errorMessage });
    }
    
    return response;
  } catch (error: any) {
    console.warn(`Request failed: ${url}`, {
      error: error?.message,
      url,
    });
    throw error;
  }
};


export type RateType = 'NIGHT' | 'HALF_DAY' | 'SHORT_REST';

interface BookingRequest {
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  room_id: number;
  check_in: string;
  check_out: string;
  rate_type?: RateType;
  number_of_guests: number;
  special_requests?: string;
}

interface Room {
  id: number;
  room_number: string;
  room_type: string;
  price_per_night: number;
  half_day_price: string | null;
  short_rest_price: string | null;
  is_active: boolean;
  status: string;
  capacity: number;
  amenities: string[];
  description: string;
  image_url: string;
}

interface Booking {
  id: number;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  room: Room;
  check_in: string;
  check_out: string;
  number_of_guests: number;
  special_requests: string;
  status: string;
  total_price: number;
  number_of_nights: number;
  payment_status: string;
  created_at: string;
}

// Rooms API
export const roomsAPI = {
  getAvailable: async (checkIn: string, checkOut: string, roomType?: string) => {
    const params = new URLSearchParams({
      check_in: checkIn,
      check_out: checkOut,
      ...(roomType && { room_type: roomType }),
    });
    const url = `${API_BASE_URL}/rooms/available/?${params}`;
    const res = await makeRequest(url);
    const data = await res.json();
    
    // Handle both array and paginated responses
    const rooms = Array.isArray(data) ? data : (data?.results || []);
    return rooms;
  },

  checkRoomAvailability: async (roomId: number, checkIn: string, checkOut: string) => {
    const rooms = await roomsAPI.getAvailable(checkIn, checkOut);
    return rooms.some((room: any) => String(room.id) === String(roomId));
  },

  getAll: async () => {
    // The API paginates the room catalogue (20 per page by default) and the
    // hotel has more rooms than fit on one page. Ask for the whole catalogue
    // in one request (the backend allows page_size up to 100) so the rooms
    // list never waits on a second sequential page; the loop below still
    // walks any remaining pages if the hotel ever grows past that.
    let url: string | null = `${API_BASE_URL}/rooms/?page_size=100&t=${Date.now()}`;
    const result: any[] = [];
    let pages = 0;

    // Hard 30s ceiling: if the backend is asleep (free-tier cold start can
    // exceed this on the very first hit), fail into the error state instead
    // of leaving the rooms skeleton spinning forever.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);

    try {
    while (url && pages < 50) {
      const res = await makeRequest(url, {
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          'Accept': 'application/json'
        }
      });

      const data = await res.json();

      if (Array.isArray(data)) {
        result.push(...data);
        url = null;
      } else if (data?.results && Array.isArray(data.results)) {
        result.push(...data.results);
        url = data.next || null;
      } else {
        console.warn('Unexpected response format from API:', data);
        throw new Error('Invalid response format from /rooms/ endpoint');
      }
      pages += 1;
    }

    return result;
    } finally {
      clearTimeout(timer);
    }
  },

  getHotelInfo: async () => {
    const url = `${API_BASE_URL}/rooms/hotel_info/`;
    const res = await makeRequest(url);
    const data = await res.json();
    
    return data;
  },
};

// Bookings API
export const bookingsAPI = {
  create: async (booking: BookingRequest, token?: string) => {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const url = `${API_BASE_URL}/bookings/`;
    
    const res = await makeRequest(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(booking),
    });

    const data = await res.json();
    return data;
  },

  search: async (email: string, phone?: string) => {
    const params = new URLSearchParams({ email });
    if (phone) params.append('phone', phone);
    
    const url = `${API_BASE_URL}/bookings/search/?${params}`;
    
    const res = await makeRequest(url);
    const data = await res.json();
    
    return data;
  },

  getById: async (id: number, proof?: { email?: string; phone?: string; token?: string }) => {
    const params = new URLSearchParams();
    if (proof?.email) params.append('email', proof.email);
    if (proof?.phone) params.append('phone', proof.phone);
    const query = params.toString();
    const url = `${API_BASE_URL}/bookings/${id}/${query ? `?${query}` : ''}`;

    const headers: HeadersInit = {};
    if (proof?.token) {
      headers.Authorization = `Bearer ${proof.token}`;
    }

    const res = await makeRequest(url, { headers });
    return res.json();
  },

  confirmPayment: async (id: number, token: string) => {
    const url = `${API_BASE_URL}/bookings/${id}/confirm_payment/`;
    
    const res = await makeRequest(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    const data = await res.json();
    return data;
  },

  checkIn: async (id: number, token: string) => {
    const url = `${API_BASE_URL}/bookings/${id}/check_in/`;
    
    const res = await makeRequest(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    const data = await res.json();
    return data;
  },

  checkOut: async (id: number, token: string) => {
    const url = `${API_BASE_URL}/bookings/${id}/check_out/`;
    
    const res = await makeRequest(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    const data = await res.json();
    return data;
  },

  cancel: async (
    id: number,
    proof?: { email?: string; phone?: string },
    token?: string
  ) => {
    const url = `${API_BASE_URL}/bookings/${id}/cancel/`;

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await makeRequest(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email: proof?.email || '',
        phone: proof?.phone || '',
      }),
    });
    
    const data = await res.json();
    return data;
  },

  getPaymentLink: async (id: number, proof?: { email?: string; phone?: string; token?: string }) => {
    const params = new URLSearchParams();
    if (proof?.email) params.append('email', proof.email);
    if (proof?.phone) params.append('phone', proof.phone);
    const query = params.toString();
    const url = `${API_BASE_URL}/bookings/${id}/payment_link/${query ? `?${query}` : ''}`;

    const headers: HeadersInit = {};
    if (proof?.token) {
      headers['Authorization'] = `Bearer ${proof.token}`;
    }

    const res = await makeRequest(url, { headers });
    return res.json();
  },

  getReceipt: async (id: number, proof?: { email?: string; phone?: string; token?: string }) => {
    const params = new URLSearchParams();
    if (proof?.email) params.append('email', proof.email);
    if (proof?.phone) params.append('phone', proof.phone);
    const query = params.toString();
    const url = `${API_BASE_URL}/bookings/${id}/receipt/${query ? `?${query}` : ''}`;

    const headers: HeadersInit = {};
    if (proof?.token) {
      headers['Authorization'] = `Bearer ${proof.token}`;
    }

    const res = await makeRequest(url, { headers });
    return res.json();
  },

  getRoomBookings: async (roomId: number) => {
    const url = `${API_BASE_URL}/bookings/?room_id=${roomId}`;
    
    const res = await makeRequest(url);
    const data = await res.json();
    
    // Handle both array and paginated responses
    const bookings = Array.isArray(data) ? data : (data?.results || []);
    return bookings;
  },
};

// Auth API
export const authAPI = {
  signup: async (email: string, password: string, name: string, phone: string) => {
    const url = `${API_BASE_URL}/auth/signup/`;
    
    const res = await makeRequest(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name, phone }),
    });
    
    const data = await res.json();
    return data;
  },

  login: async (email: string, password: string) => {
    const url = `${API_BASE_URL}/auth/login/`;
    
    const res = await makeRequest(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    
    const data = await res.json();
    return data;
  },

  sendOtp: async (email: string) => {
    const url = `${API_BASE_URL}/auth/send_otp/`;
    
    const res = await makeRequest(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    
    const data = await res.json();
    return data;
  },

  verifyOtp: async (email: string, token: string) => {
    const url = `${API_BASE_URL}/auth/verify_otp/`;
    
    const res = await makeRequest(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, token }),
    });
    
    const data = await res.json();
    return data;
  },

  refreshToken: async (refreshToken: string) => {
    const url = `${API_BASE_URL}/auth/refresh_token/`;
    
    const res = await makeRequest(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    
    const data = await res.json();
    return data;
  },
};
