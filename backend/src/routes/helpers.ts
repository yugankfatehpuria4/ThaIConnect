import { Request } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import type { PhoneMessageResult } from '../services/notify';
import { BloodGroup, DonorProfile, PatientInput } from '../types/matching';

// Small helpers shared by the route files.

export const bloodGroups: BloodGroup[] = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];
// ─── Zod validation schemas ───────────────────────────────────────────────────
// Most request schemas are imported from @thalai/shared (see the imports at
// the top). The ones below check Mongo ids, so they stay here with mongoose.
export const SosRespondSchema = z.object({
  sosId: z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid sosId'),
  response: z.enum(['accepted', 'rejected']),
});

export const ObjectIdSchema = z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid id');

export const DonationRequestSchema = z.object({
  donorId: ObjectIdSchema,
  hospital: z.string().trim().min(1).max(200).optional(),
  note: z.string().trim().max(500).optional(),
});

// Bounded pagination for list endpoints — caps result sets so a growing table
// can't cause memory spikes / slow responses. Keeps the array response shape,
// so existing clients keep working; they can opt into ?limit= & ?skip=.
export function parsePagination(req: Request, defaultLimit = 100, maxLimit = 200) {
  const rawLimit = Number(req.query.limit);
  const rawSkip = Number(req.query.skip);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), maxLimit) : defaultLimit;
  const skip = Number.isFinite(rawSkip) && rawSkip > 0 ? Math.floor(rawSkip) : 0;
  return { limit, skip };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
export function isBloodGroup(value: unknown): value is BloodGroup {
  return typeof value === 'string' && bloodGroups.includes(value as BloodGroup);
}

export function isPatientInput(body: unknown): body is PatientInput {
  if (!body || typeof body !== 'object') return false;
  const c = body as { bloodGroup?: unknown; location?: { lat?: unknown; lng?: unknown } };
  return (
    isBloodGroup(c.bloodGroup) &&
    typeof c.location?.lat === 'number' &&
    typeof c.location?.lng === 'number'
  );
}

export function parseQueryOrBody(req: Request) {
  const rawBG = req.query.bloodGroup || (req.body as any)?.bloodGroup;
  const rawLat = req.query.lat || (req.body as any)?.lat;
  const rawLng = req.query.lng || (req.body as any)?.lng;
  return {
    bloodGroup: rawBG != null ? String(rawBG).toUpperCase() : undefined,
    lat: rawLat != null ? Number(rawLat) : undefined,
    lng: rawLng != null ? Number(rawLng) : undefined,
  };
}

// One SOS delivery-log entry for a WhatsApp/SMS attempt.
export function phoneLog(result: PhoneMessageResult, recipientUserId: unknown, event: string) {
  return {
    channel: result.channel,
    recipientUserId: recipientUserId as mongoose.Types.ObjectId,
    event,
    status: result.status,
    reason: result.reason,
    createdAt: new Date(),
  };
}

export function escapeHtml(value: unknown): string {
  const chars: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };

  return String(value ?? '').replace(/[&<>"']/g, (char) => chars[char]);
}

export function getAiServiceConfig() {
  const baseUrl = (process.env.AI_SERVICE_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5001')).trim();
  const apiKey = (process.env.AI_SERVICE_API_KEY || '').trim();

  if (!baseUrl) {
    throw new Error('AI_SERVICE_URL must be configured.');
  }

  if (!apiKey && process.env.NODE_ENV === 'production') {
    throw new Error('AI_SERVICE_API_KEY must be configured in production.');
  }

  return { baseUrl: baseUrl.replace(/\/$/, ''), apiKey };
}

export function mapUserToDonorProfile(user: any): DonorProfile | null {
  if (!isBloodGroup(user.bloodGroup)) return null;
  const coordinates = user.location?.coordinates;
  if (!coordinates || coordinates.length < 2) return null;
  const [lng, lat] = coordinates;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  return {
    id: String(user._id),
    name: user.name,
    bloodGroup: user.bloodGroup,
    location: { lat, lng },
    available: user.avail === 'Available',
    lastDonation: user.lastDonated ?? new Date('2024-01-01'),
    responseRate: typeof user.score === 'number' ? Math.max(0, Math.min(user.score / 100, 1)) : 0.5,
  };
}

// Donors may give blood again 90 days after their last donation. Add this to a
// donor search so recent donors aren't asked again too early.
export const DONATION_GAP_DAYS = 90;
export function eligibleToDonateFilter() {
  const cutoff = new Date(Date.now() - DONATION_GAP_DAYS * 24 * 60 * 60 * 1000);
  return { $or: [{ lastDonated: null }, { lastDonated: { $lte: cutoff } }] };
}
