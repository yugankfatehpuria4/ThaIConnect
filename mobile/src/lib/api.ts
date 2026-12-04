import { API_URL } from './config';
import type { BloodGroup } from './theme';

// ─── Response shapes (mirror backend/src/routes) ─────────────────────────────
export type Availability = 'Available' | 'Maybe' | 'Offline';

export type User = {
  id: string;
  name: string;
  role: 'donor' | 'patient' | 'admin';
  email: string;
  phone?: string;
  bloodGroup?: BloodGroup;
  avail?: Availability;
  lastDonated?: string;
  hasLocation?: boolean;
  location?: { lat: number; lng: number } | null; // the saved position
};

export type SosAlert = {
  _id: string;
  bloodGroup: BloodGroup;
  hospital?: string;
  location: { type: 'Point'; coordinates: [number, number] }; // [lng, lat]
  requestType: 'sos' | 'direct';
  patientId?: { _id: string; name: string; bloodGroup?: string } | null;
  status: 'active' | 'resolved' | 'expired' | 'dispatched';
  createdAt: string;
  expiresAt: string;
};

export type DonorDashboard = {
  totalDonations: number;
  daysUntilEligible: number;
  responseRate: string;
  impactPoints: number;
};

export type Donation = {
  _id: string;
  date: string;
  location: string;
  type: string;
  recipientType: string;
  status: string;
  unitsDonated?: number;
  verified?: boolean;
};

// ─── Patient ─────────────────────────────────────────────────────────────────
// One of the patient's own SOS requests (GET /sos).
export type PatientSos = {
  _id: string;
  bloodGroup?: string;
  hospital?: string;
  requestType?: 'sos' | 'direct';
  status: 'active' | 'dispatched' | 'resolved' | 'completed' | 'expired' | 'cancelled';
  createdAt: string;
  completedAt?: string;
  acceptedDonor?: { name?: string; phone?: string; bloodGroup?: string } | null;
};

// A compatible, available donor near the patient (GET /donors/nearby).
export type NearbyDonor = {
  _id: string;
  name: string;
  bloodGroup?: string;
  distance: string; // km
  status?: string; // the donor's availability: 'Available' (only these are returned)
  donationCount?: number;
  lastDonated?: string | null;
  location?: { coordinates: [number, number] }; // [lng, lat]
};

// GET /patient/timeline. Dates are null until a transfusion is recorded.
export type Timeline = {
  lastTransfusion: string | null;
  nextTransfusion: string | null;
  estimated: boolean;
  status: string;
};

export type Achievements = {
  badges: string[];
  milestones: { bronze: boolean; silver: boolean; gold: boolean };
};

// ─── Client ──────────────────────────────────────────────────────────────────
export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

// Called when a signed-in request gets 401 (token expired or revoked).
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

const TIMEOUT_MS = 15000;

export async function api<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown } = {},
): Promise<T> {
  if (!API_URL) {
    throw new ApiError('Server address is not configured. Set EXPO_PUBLIC_API_URL.', 0);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        // Tells the backend to return the session token in the body instead of
        // a browser cookie (see startSession in backend/src/routes/api.ts).
        'X-Client-Type': 'mobile',
        ...(authToken && { Authorization: `Bearer ${authToken}` }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && authToken) onUnauthorized?.();
  if (!res.ok) {
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong';
}
