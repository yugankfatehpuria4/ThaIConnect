import 'dotenv/config';
import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import User from '../models/User';
import SOSAlert from '../models/SOSAlert';
import Appointment from '../models/Appointment';
import { matchDonors } from '../services/matchingService';
import { BloodGroup, DonorProfile, PatientInput } from '../types/matching';
import { isEmailServiceConfigured, sendEmail } from '../services/emailService';
import { isCompatible } from '../utils/bloodCompatibility';
import { calculateDistance } from '../utils/haversine';
import { calculateScore } from '../services/scoring';
import { sendPhoneMessage, type PhoneMessageResult } from '../services/notify';
import {
  acceptConfirmedToDonor,
  directRequestForDonor,
  donorAcceptedToPatient,
  requestSentToPatient,
  sosAlertForDonor,
  sosSentToPatient,
} from '../services/sosMessages';
import { sendPushToUsers } from '../services/push';
import { computeClinicalPrediction } from '../services/clinicalPrediction';
import { generateClinicalAssistantReply } from '../services/clinicalChat';
import {
  AdminUserUpdateSchema,
  AppointmentInputSchema,
  ChatMessageSchema,
  LocationSchema,
  LoginSchema,
  PredictionInputSchema,
  ProfileUpdateSchema,
  PushTokenRemoveSchema,
  PushTokenSchema,
  RegisterSchema,
  SosCreateSchema,
  SosPublicCreateSchema,
  TimelineEntrySchema,
  normalizePhone,
} from '@thalai/shared';

const router = Router();

// ─── JWT Secret ──────────────────────────────────────────────────────────────
function resolveJwtSecret(): string {
  const configuredSecret = process.env.JWT_SECRET;
  const isProd = process.env.NODE_ENV === 'production';

  if (configuredSecret && configuredSecret.length >= 32) {
    return configuredSecret;
  }

  if (isProd) {
    throw new Error('JWT_SECRET must be configured and at least 32 characters long.');
  }

  console.warn('JWT_SECRET is missing/short. Using ephemeral dev secret.');
  return crypto.randomBytes(48).toString('hex');
}

const JWT_SECRET = resolveJwtSecret();
const bloodGroups: BloodGroup[] = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

// ─── Auth cookie (httpOnly — JWT is never exposed to browser JavaScript) ─────
const AUTH_COOKIE = 'token';
const IS_PROD = process.env.NODE_ENV === 'production';
const AUTH_COOKIE_MAX_AGE = 24 * 60 * 60 * 1000; // 24h — matches JWT expiry

function authCookieOptions() {
  return {
    httpOnly: true,
    secure: IS_PROD,          // require HTTPS in production
    sameSite: 'lax' as const, // API is same-origin via the Next.js proxy
    path: '/',
  };
}

function issueAuthCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE, token, { ...authCookieOptions(), maxAge: AUTH_COOKIE_MAX_AGE });
}

// ─── App sessions (mobile + desktop) ─────────────────────────────────────────
// The phone and desktop apps have no browser cookie jar, so they send
// `X-Client-Type: mobile` or `desktop` and get the JWT in the response body.
// They keep it in the OS secure store (Keychain / Keystore) and send it as a
// Bearer header. Web clients are unchanged: cookie only, token never in the body.
// App sessions last longer so a donor stays reachable without re-login.
const MOBILE_TOKEN_TTL = '30d';

function isAppClient(req: Request): boolean {
  const clientType = req.get('x-client-type');
  return clientType === 'mobile' || clientType === 'desktop';
}

// Signs the session JWT and delivers it the way the calling client expects.
// Returns the token only for app clients (so it can go in the body).
function startSession(req: Request, res: Response, user: { _id: unknown; role: string }): string | undefined {
  if (isAppClient(req)) {
    return jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: MOBILE_TOKEN_TTL });
  }
  const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
  issueAuthCookie(res, token);
  return undefined;
}

// ─── Dev auth bypass — NEVER allowed in production ───────────────────────────
const ALLOW_DEV_AUTH_BYPASS =
  process.env.ALLOW_DEV_AUTH_BYPASS === 'true' &&
  process.env.NODE_ENV !== 'production' &&
  process.env.NODE_ENV !== 'staging';

// ─── Rate limiters ────────────────────────────────────────────────────────────
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  message: { error: 'Too many attempts. Please try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

export const sosLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 5,
  message: { error: 'Too many SOS requests. Please wait before trying again.' },
  standardHeaders: true,
  legacyHeaders: false,
});

export const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: { error: 'Too many requests. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── Zod validation schemas ───────────────────────────────────────────────────
// Most request schemas are imported from @thalai/shared (see the imports at
// the top). The ones below check Mongo ids, so they stay here with mongoose.
const SosRespondSchema = z.object({
  sosId: z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid sosId'),
  response: z.enum(['accepted', 'rejected']),
});

const ObjectIdSchema = z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid id');

const DonationRequestSchema = z.object({
  donorId: ObjectIdSchema,
  hospital: z.string().trim().min(1).max(200).optional(),
  note: z.string().trim().max(500).optional(),
});


// ─── Types ────────────────────────────────────────────────────────────────────
type AuthenticatedRequest = Request & { user?: any; io?: any };

// Bounded pagination for list endpoints — caps result sets so a growing table
// can't cause memory spikes / slow responses. Keeps the array response shape,
// so existing clients keep working; they can opt into ?limit= & ?skip=.
function parsePagination(req: Request, defaultLimit = 100, maxLimit = 200) {
  const rawLimit = Number(req.query.limit);
  const rawSkip = Number(req.query.skip);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), maxLimit) : defaultLimit;
  const skip = Number.isFinite(rawSkip) && rawSkip > 0 ? Math.floor(rawSkip) : 0;
  return { limit, skip };
}

// ─── Auth Middleware ──────────────────────────────────────────────────────────
export const authMiddleware = async (req: Request, res: Response, next: Function) => {
  try {
    const reqWithUser = req as AuthenticatedRequest;
    // Prefer the httpOnly cookie; fall back to a Bearer header for API tooling.
    const token = (req as any).cookies?.[AUTH_COOKIE] || req.headers.authorization?.split(' ')[1];

    if (!token) {
      if (ALLOW_DEV_AUTH_BYPASS) {
        const devUserId = req.headers['x-dev-user-id'];
        if (typeof devUserId === 'string' && mongoose.Types.ObjectId.isValid(devUserId)) {
          const devUser = await User.findById(devUserId).exec();
          if (devUser) {
            reqWithUser.user = devUser;
            return next();
          }
        }
      }
      return res.status(401).json({ error: 'Authorization token is required' });
    }

    const decoded = jwt.verify(token, JWT_SECRET) as any;
    // Purpose-scoped tokens (the 60s socket ticket) are not session tokens.
    // Now that Bearer auth is a real path (mobile app), don't let one pass here.
    if (decoded?.purpose) return res.status(401).json({ error: 'Unauthorized' });
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ error: 'User not found' });
    reqWithUser.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
};

type Role = 'patient' | 'donor' | 'admin';

// The role always comes from the database user loaded by authMiddleware, never
// from the token or the request. The allowed roles are kept on the guard so the
// route inventory test can check that every route declares who may call it.
export const requireRole = (...roles: Role[]) => {
  const guard = (req: Request, res: Response, next: Function) => {
    const user = (req as AuthenticatedRequest).user;
    if (!user || !roles.includes(user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    return next();
  };
  return Object.assign(guard, { roles });
};

// For routes every signed-in user may call (their own profile, location, chat).
const anyRole = requireRole('patient', 'donor', 'admin');

// Verify a short-lived Socket.IO handshake ticket (see /auth/socket-ticket).
// Returns the authenticated identity or null — the socket layer trusts this,
// never a client-supplied user id.
export function verifySocketTicket(token: string): { id: string; role: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    if (decoded?.purpose !== 'socket' || !decoded?.id) return null;
    return { id: String(decoded.id), role: String(decoded.role) };
  } catch {
    return null;
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function isBloodGroup(value: unknown): value is BloodGroup {
  return typeof value === 'string' && bloodGroups.includes(value as BloodGroup);
}

function isPatientInput(body: unknown): body is PatientInput {
  if (!body || typeof body !== 'object') return false;
  const c = body as { bloodGroup?: unknown; location?: { lat?: unknown; lng?: unknown } };
  return (
    isBloodGroup(c.bloodGroup) &&
    typeof c.location?.lat === 'number' &&
    typeof c.location?.lng === 'number'
  );
}

function parseQueryOrBody(req: Request) {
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
function phoneLog(result: PhoneMessageResult, recipientUserId: unknown, event: string) {
  return {
    channel: result.channel,
    recipientUserId: recipientUserId as mongoose.Types.ObjectId,
    event,
    status: result.status,
    reason: result.reason,
    createdAt: new Date(),
  };
}

function escapeHtml(value: unknown): string {
  const chars: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };

  return String(value ?? '').replace(/[&<>"']/g, (char) => chars[char]);
}

function getAiServiceConfig() {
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

function mapUserToDonorProfile(user: any): DonorProfile | null {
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

// ─── Auth Routes ──────────────────────────────────────────────────────────────

// Register — admin role blocked from self-registration
router.post('/auth/register', authLimiter, async (req: Request, res: Response) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    const issues = parsed.error.issues ?? (parsed.error as any).errors ?? [];
    return res.status(400).json({ error: issues[0]?.message ?? 'Invalid input' });
  }
  const { name, email, phone, password, role, bloodGroup, age } = parsed.data;

  try {
    const existing = await User.findOne({ email: email.toLowerCase() }).exec();
    if (existing) {
      return res.status(409).json({ error: 'User with this email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const newUser = await User.create({
      name,
      email: email.toLowerCase(),
      phone,
      password: hashedPassword,
      role,
      ...(bloodGroup && { bloodGroup }),
      ...(typeof age === 'number' && { age }),
    });

    const token = startSession(req, res, newUser);
    return res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: newUser._id,
        name: newUser.name,
        role: newUser.role,
        email: newUser.email,
        phone: newUser.phone,
        bloodGroup: newUser.bloodGroup,
        age: newUser.age,
      },
      ...(token && { token }),
    });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ error: 'Failed to register user' });
  }
});

// Login
router.post('/auth/login', authLimiter, async (req: Request, res: Response) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'email and password are required' });
  }
  const { email, password } = parsed.data;

  try {
    const user = await User.findOne({ email: email.toLowerCase() }).exec();
    if (!user || !user.password) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = startSession(req, res, user);
    return res.json({
      message: 'Login successful',
      user: {
        id: user._id,
        name: user.name,
        role: user.role,
        email: user.email,
        phone: user.phone,
        bloodGroup: user.bloodGroup,
        age: user.age,
      },
      ...(token && { token }),
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Login failed' });
  }
});

// Logout — clears the auth cookie so the session ends server-side too.
router.post('/auth/logout', (_req: Request, res: Response) => {
  res.clearCookie(AUTH_COOKIE, authCookieOptions());
  return res.json({ message: 'Logged out' });
});

// Current session — lets the frontend confirm auth and fetch the user record
// without any token living in JavaScript.
router.get('/auth/me', authMiddleware, anyRole, (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user;
  const coords = user.location?.coordinates;
  const hasLocation = Array.isArray(coords) && coords.length >= 2;
  return res.json({
    user: {
      id: user._id,
      name: user.name,
      role: user.role,
      email: user.email,
      phone: user.phone,
      bloodGroup: user.bloodGroup,
      age: user.age,
      avail: user.avail,
      lastDonated: user.lastDonated,
      hasLocation,
      // The user's own last saved position (GeoJSON stores [lng, lat]).
      location: hasLocation ? { lat: coords[1], lng: coords[0] } : null,
    },
  });
});

// Short-lived ticket to authenticate the (cross-origin) Socket.IO handshake.
// The httpOnly session cookie can't reach the socket's origin, so we mint a
// 60-second, single-purpose token the client passes in the handshake `auth`.
router.get('/auth/socket-ticket', authMiddleware, anyRole, (req: Request, res: Response) => {
  const user = (req as AuthenticatedRequest).user;
  const ticket = jwt.sign(
    { id: user._id, role: user.role, purpose: 'socket' },
    JWT_SECRET,
    { expiresIn: '60s' },
  );
  return res.json({ ticket });
});

// Save the signed-in user's real location. Registration doesn't collect it, so
// without this a patient can't send an SOS (needs an origin) and a donor is
// never matched by the $near query. The frontend calls this once it has the
// browser geolocation.
router.post('/me/location', authMiddleware, anyRole, async (req: Request, res: Response) => {
  const parsed = LocationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid lat and lng are required' });
  }
  const user = (req as AuthenticatedRequest).user;
  const { lat, lng } = parsed.data;
  await User.findByIdAndUpdate(user._id, {
    location: { type: 'Point', coordinates: [lng, lat] }, // GeoJSON is [lng, lat]
  });
  return res.json({ success: true });
});

// Register this device for SOS push notifications (mobile app). A device token
// belongs to exactly one account: if another user signed in on this phone
// earlier, the token moves to the current user so they don't get each other's
// medical alerts.
router.post('/me/push-token', authMiddleware, requireRole('patient', 'donor'), generalLimiter, async (req: Request, res: Response) => {
  const parsed = PushTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid push token' });
  }
  const user = (req as AuthenticatedRequest).user;
  const { token, platform } = parsed.data;
  try {
    await User.updateMany({ 'pushTokens.token': token }, { $pull: { pushTokens: { token } } }).exec();
    await User.findByIdAndUpdate(user._id, {
      $push: { pushTokens: { $each: [{ token, platform, updatedAt: new Date() }], $slice: -5 } },
    }).exec();
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Failed to register device' });
  }
});

// Unregister on sign-out, so a logged-out phone stops receiving SOS alerts.
router.delete('/me/push-token', authMiddleware, requireRole('patient', 'donor'), async (req: Request, res: Response) => {
  const parsed = PushTokenRemoveSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'token is required' });
  }
  const { token } = parsed.data;
  const user = (req as AuthenticatedRequest).user;
  try {
    await User.findByIdAndUpdate(user._id, { $pull: { pushTokens: { token } } }).exec();
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Failed to unregister device' });
  }
});

// Self-service profile fields. Before this, only an admin could set a donor's
// blood group or availability, and a donor without a blood group is never
// matched by SOS.
router.patch('/me/profile', authMiddleware, requireRole('donor', 'patient'), async (req: Request, res: Response) => {
  const parsed = ProfileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update' });
  }
  const user = (req as AuthenticatedRequest).user;
  if (parsed.data.avail && user.role !== 'donor') {
    return res.status(403).json({ error: 'Only donors have an availability status' });
  }
  try {
    const updated = await User.findByIdAndUpdate(user._id, parsed.data, { returnDocument: 'after', runValidators: true })
      .select('name role email phone bloodGroup age avail lastDonated').exec();
    return res.json({ user: updated });
  } catch {
    return res.status(500).json({ error: 'Failed to update profile' });
  }
});

// ─── User / Donor Routes ──────────────────────────────────────────────────────

// Get all donors — now requires auth (issue #3)
router.get('/donors', authMiddleware, requireRole('patient', 'admin'), generalLimiter, async (req: Request, res: Response) => {
  try {
    const { limit, skip } = parsePagination(req);
    const donors = await User.find({ role: 'donor' })
      .select('name role bloodGroup location avail lastDonated donationsCount score initials')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .exec();
    res.json(donors);
  } catch {
    res.status(500).json({ error: 'Failed to fetch donors' });
  }
});

// Get ALL users (admin only)
router.get('/users', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const { limit, skip } = parsePagination(req);
    const users = await User.find().select('-password').sort({ createdAt: -1 }).skip(skip).limit(limit).exec();
    res.json(users);
  } catch {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// Update a user (admin only)
router.put('/users/:id', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }
  const parsed = AdminUserUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user update' });
  }
  const updates = parsed.data;

  // Stop an admin from locking everyone out by demoting their own account.
  const admin = (req as AuthenticatedRequest).user;
  if (String(admin._id) === id && updates.role && updates.role !== 'admin') {
    return res.status(400).json({ error: "You can't remove your own admin role." });
  }

  try {
    if (updates.email) {
      const taken = await User.findOne({ email: updates.email.toLowerCase(), _id: { $ne: id } }).exec();
      if (taken) return res.status(409).json({ error: 'Another account already uses this email.' });
    }
    const updated = await User.findByIdAndUpdate(id, updates, { returnDocument: 'after', runValidators: true }).select('-password').exec();
    if (!updated) return res.status(404).json({ error: 'User not found' });
    res.json(updated);
  } catch {
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// Delete a user (admin only)
router.delete('/users/:id', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: 'Invalid user id' });
  }
  if (String((req as AuthenticatedRequest).user._id) === id) {
    return res.status(400).json({ error: "You can't delete your own account while signed in as admin." });
  }
  try {
    const deleted = await User.findByIdAndDelete(id).exec();
    if (!deleted) return res.status(404).json({ error: 'User not found' });
    res.json({ success: true, message: 'User deleted' });
  } catch {
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

// Admin: get real user stats
router.get('/admin/stats', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const [totalUsers, totalDonors, totalPatients] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'donor' }),
      User.countDocuments({ role: 'patient' }),
    ]);
    const activeSOS = await SOSAlert.countDocuments({ status: 'active' });
    res.json({ totalUsers, totalDonors, totalPatients, activeSOS });
  } catch {
    res.status(500).json({ error: 'Failed to fetch admin stats' });
  }
});

import DonorProfileModel from '../models/DonorProfile';
import Donation from '../models/Donation';
import Achievement from '../models/Achievement';

// Seed mock data (dev only)
router.post('/seed', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_SEED_DATA !== 'true') {
    return res.status(404).json({ error: 'Not found' });
  }
  try {
    await User.deleteMany({});
    await DonorProfileModel.deleteMany({});
    await Donation.deleteMany({});
    await Achievement.deleteMany({});
    await User.syncIndexes();

    const donorsData = [
      { name: 'Arjun Sharma', email: 'arjun@example.com', role: 'donor', bloodGroup: 'B+', location: { type: 'Point', coordinates: [77.1025, 28.7041] }, avail: 'Available', password: await bcrypt.hash('password123', 12) },
      { name: 'Priya Kapoor', email: 'priya@example.com', role: 'donor', bloodGroup: 'B+', location: { type: 'Point', coordinates: [77.1302, 28.9989] }, avail: 'Available', password: await bcrypt.hash('password123', 12) },
      { name: 'Vikram Mehta', email: 'vikram@example.com', role: 'donor', bloodGroup: 'O+', location: { type: 'Point', coordinates: [77.1802, 28.9989] }, avail: 'Maybe', password: await bcrypt.hash('password123', 12) },
      { name: 'Neha Verma', email: 'neha@example.com', role: 'donor', bloodGroup: 'AB+', location: { type: 'Point', coordinates: [77.209, 28.6139] }, avail: 'Available', password: await bcrypt.hash('password123', 12) },
    ];

    const insertedUsers = await User.insertMany(donorsData);

    for (let i = 0; i < insertedUsers.length; i++) {
      const u = insertedUsers[i];
      const m = 3 - i;
      await DonorProfileModel.create({ userId: u._id, totalDonations: 7 * m, lastDonationDate: new Date('2025-02-01'), responseStats: { totalSOS: 10 * m, acceptedSOS: 9 * m }, impactPoints: 1260 * m });
      await Donation.insertMany([
        { donorId: u._id, date: new Date('2025-02-28'), location: 'AIIMS Delhi', type: 'Whole blood', recipientType: 'Thalassemia patient', status: 'Completed', verified: true, unitsDonated: 1 },
        { donorId: u._id, date: new Date('2024-11-15'), location: 'Safdarjung', type: 'Whole blood', recipientType: 'Emergency SOS', status: 'Completed', verified: true, unitsDonated: 2 },
      ]);
      await Achievement.create({ donorId: u._id, badges: ['First Drop', 'SOS Hero', '5 Lives Saved'], milestones: { bronze: true, silver: false, gold: false } });
    }

    res.json({ message: 'Seed data inserted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to seed data' });
  }
});

// ─── SOS Routes ───────────────────────────────────────────────────────────────

// Public Emergency SOS (No Login / Credentials Required)
router.post('/sos/public', sosLimiter, async (req: Request, res: Response) => {
  const io = (req as any).io;
  const parsed = SosPublicCreateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return res.status(400).json({ error: issue?.message || 'Invalid emergency SOS details' });
  }

  const {
    patientName,
    phone,
    bloodGroup,
    hospital,
    lat,
    lng,
    patientAge,
    emergencyReason,
  } = parsed.data;

  try {
    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) {
      return res.status(400).json({ error: 'A valid mobile number is required for emergency alerts.' });
    }

    // Check for an active recent SOS on this phone number
    const activeSos = await SOSAlert.findOne({
      contactPhone: normalizedPhone,
      status: { $in: ['active', 'dispatched'] },
      createdAt: { $gte: new Date(Date.now() - 5 * 60 * 1000) },
    }).sort({ createdAt: -1 });

    if (activeSos) {
      return res.status(400).json({
        error: 'An active SOS has already been dispatched for this contact number. Please wait for donors or hospital contact.',
        sosId: activeSos._id,
      });
    }

    // Find or create emergency guest patient
    let guestUser = await User.findOne({ phone: normalizedPhone, role: 'patient' });
    if (!guestUser) {
      const guestEmail = `sos_${Date.now()}_${Math.floor(Math.random() * 10000)}@emergency.thalai`;
      guestUser = await User.create({
        name: patientName,
        phone: normalizedPhone,
        email: guestEmail,
        password: crypto.randomBytes(16).toString('hex'),
        role: 'patient',
        bloodGroup,
        location: { type: 'Point', coordinates: [lng, lat] },
      });
    } else {
      await User.findByIdAndUpdate(guestUser._id, {
        name: patientName,
        bloodGroup,
        location: { type: 'Point', coordinates: [lng, lat] },
      });
    }

    // Search for compatible donors within 15 km, expanding to 50 km if none
    let donors = await User.find({
      role: 'donor',
      avail: 'Available',
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: 15000,
        },
      },
    }).limit(25).exec();

    if (donors.length === 0) {
      donors = await User.find({
        role: 'donor',
        avail: 'Available',
        location: {
          $near: {
            $geometry: { type: 'Point', coordinates: [lng, lat] },
            $maxDistance: 50000,
          },
        },
      }).limit(25).exec();
    }

    const compatibleDonors = donors
      .filter((donor) => isBloodGroup(donor.bloodGroup) && isCompatible(donor.bloodGroup, bloodGroup))
      .slice(0, 5);

    const alert = await SOSAlert.create({
      patientId: guestUser._id,
      bloodGroup,
      location: { type: 'Point', coordinates: [lng, lat] },
      hospital: hospital || 'Nearest Emergency Center',
      patientName,
      contactPhone: normalizedPhone,
      patientAge,
      emergencyReason: emergencyReason || 'Urgent Thalassemia Transfusion Requirement',
      isGuest: true,
      requestType: 'sos',
      escalateAt: new Date(Date.now() + 30 * 1000),
      deliveryLogs: [],
    });

    if (io) {
      compatibleDonors.forEach((donor) => {
        io.to(donor._id.toString()).emit('sos-alert', {
          sosId: alert._id,
          bloodGroup: alert.bloodGroup,
          location: alert.location,
          hospital: alert.hospital,
          patientName,
          contactPhone: normalizedPhone,
          patientAge,
          emergencyReason: alert.emergencyReason,
          isGuest: true,
          requestType: 'sos',
        });
      });
    }

    // Set emergency session token cookie so guest patient can track responses via sockets
    const guestToken = jwt.sign(
      { id: guestUser._id, role: 'patient', name: guestUser.name, isGuest: true },
      resolveJwtSecret(),
      { expiresIn: '12h' }
    );
    res.cookie('token', guestToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 12 * 60 * 60 * 1000,
    });

    const distanceToDonor = (donor: any): number | null => {
      const coords = donor.location?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return null;
      return calculateDistance(lat, lng, coords[1], coords[0]);
    };

    const socketLogs = compatibleDonors.map((donor) => ({
      channel: 'socket' as const,
      recipientUserId: donor._id,
      recipientEmail: typeof donor.email === 'string' ? donor.email : undefined,
      event: 'sos-created',
      status: 'sent' as const,
      createdAt: new Date(),
    }));
    alert.deliveryLogs.push(...socketLogs);

    void Promise.all([
      sendPhoneMessage(normalizedPhone, sosSentToPatient(alert, compatibleDonors.length)),
      ...compatibleDonors.map((d) =>
        sendPhoneMessage(d.phone, sosAlertForDonor(alert, distanceToDonor(d)))
      ),
    ]).catch((err) => console.warn('Guest SOS notification dispatch notice:', err));

    await alert.save();

    return res.status(201).json({
      success: true,
      sosId: alert._id,
      patientId: guestUser._id,
      donorsNotified: compatibleDonors.length,
      patientName,
      contactPhone: normalizedPhone,
      hospital: alert.hospital,
      bloodGroup,
      message:
        compatibleDonors.length > 0
          ? `${compatibleDonors.length} compatible donor(s) nearby alerted in real time.`
          : 'Emergency SOS registered with regional blood banks and emergency centers.',
    });
  } catch (error) {
    console.error('Public SOS failure:', error);
    return res.status(500).json({ error: 'Failed to create emergency SOS. Please call local emergency services immediately.' });
  }
});

// Create SOS Alert (for authenticated patients)
router.post('/sos', authMiddleware, requireRole('patient'), sosLimiter, async (req: Request, res: Response) => {
  const patient = (req as any).user;
  const io = (req as any).io;
  const parsed = SosCreateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid SOS request' });
  }

  try {
    // Only block if there's an ACTIVE (unresolved) recent SOS
    const lastSOS = await SOSAlert.findOne({
      patientId: patient._id,
      status: { $in: ['active', 'dispatched'] },
      createdAt: { $gte: new Date(Date.now() - 5 * 60 * 1000) },
    }).sort({ createdAt: -1 });

    if (lastSOS) {
      return res.status(400).json({ error: 'You already have an active SOS. Wait for it to resolve before sending another.' });
    }

    let patientCoords = patient.location?.coordinates;
    const bodyLat = typeof (parsed.data as any).lat === 'number' ? (parsed.data as any).lat : undefined;
    const bodyLng = typeof (parsed.data as any).lng === 'number' ? (parsed.data as any).lng : undefined;

    if ((!patientCoords || patientCoords.length < 2) && typeof bodyLat === 'number' && typeof bodyLng === 'number') {
      await User.findByIdAndUpdate(patient._id, {
        location: { type: 'Point', coordinates: [bodyLng, bodyLat] },
      });
      patientCoords = [bodyLng, bodyLat];
    }

    if (!patientCoords || patientCoords.length < 2) {
      return res.status(400).json({ error: 'We could not detect your location. Please allow location access in your browser, reopen the dashboard, then try again.' });
    }
    const [patientLng, patientLat] = patientCoords;

    const requestedBlood = parsed.data.bloodGroup;
    const bloodNeeded: BloodGroup | null = requestedBlood
      ? requestedBlood
      : isBloodGroup(patient.bloodGroup)
        ? patient.bloodGroup
        : null;

    if (!bloodNeeded) {
      return res.status(400).json({ error: 'Blood group is required. Select one in the SOS form or update your profile.' });
    }

    const donors = await User.find({
      role: 'donor',
      avail: 'Available',
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: [patientLng, patientLat] },
          $maxDistance: 15000,
        },
      },
    }).limit(25).exec();

    const compatibleDonorsObjs = donors
      .filter((donor) => {
        if (!isBloodGroup(donor.bloodGroup)) return false;
        return isCompatible(donor.bloodGroup, bloodNeeded);
      })
      .map((d) => ({ donor: d, score: calculateScore(d, patient) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    const compatibleDonors = compatibleDonorsObjs.map((d) => d.donor);

    const patientName = parsed.data.patientName || patient.name || 'Patient';
    const contactPhone = parsed.data.phone || patient.phone || undefined;
    const patientAge = parsed.data.patientAge ?? patient.age;
    const emergencyReason = parsed.data.emergencyReason;
    const hospital = parsed.data.hospital || 'Nearest Emergency Center';

    const alert = await SOSAlert.create({
      patientId: patient._id,
      bloodGroup: bloodNeeded,
      location: patient.location,
      hospital,
      patientName,
      contactPhone,
      patientAge,
      emergencyReason,
      isGuest: false,
      requestType: 'sos',
      escalateAt: new Date(Date.now() + 30 * 1000),
      deliveryLogs: [],
    });

    // Broadcast to public / hospital room so dashboards and nearby monitors pick up the emergency immediately
    io.emit('sos-public-alert', {
      sosId: alert._id,
      bloodGroup: alert.bloodGroup,
      hospital: alert.hospital,
      patientName,
      contactPhone,
      patientAge,
      emergencyReason,
      isGuest: false,
    });

    if (compatibleDonors.length === 0) {
      if (contactPhone) {
        sendPhoneMessage(
          contactPhone,
          `🚨 ThalAI Connect: Emergency request for ${bloodNeeded} blood registered at ${hospital}. Hospital blood bank and emergency units have been notified.`,
        ).catch(() => {});
      }
      return res.status(201).json({
        success: true,
        alert,
        donorsNotified: 0,
        hospital: alert.hospital,
        patientName,
        contactPhone,
        bloodGroup: alert.bloodGroup,
        message: `Emergency SOS registered at ${alert.hospital}. Regional blood bank and emergency registry alerted.`,
        emailDelivery: { configured: isEmailServiceConfigured(), attempted: 0, sent: 0, skipped: 0, failed: 0 },
        pushDelivery: { attempted: 0, sent: 0 },
      });
    }

    compatibleDonors.forEach((donor) => {
      io.to(donor._id.toString()).emit('sos-alert', {
        sosId: alert._id,
        bloodGroup: alert.bloodGroup,
        location: alert.location,
        hospital: alert.hospital,
        patientName,
        contactPhone,
        patientAge,
        emergencyReason,
        isGuest: false,
        requestType: 'sos',
      });
    });

    const distanceToDonor = (donor: any): number | null => {
      const coords = donor.location?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return null;
      return calculateDistance(patientLat, patientLng, coords[1], coords[0]);
    };

    // Auto-escalation is handled by the persistent SOS sweeper (services/sosSweeper.ts),
    // driven by alert.escalateAt — so it survives server restarts, unlike the old
    // in-memory setTimeout that silently dropped escalations on redeploy.

    const socketLogs = compatibleDonors.map((donor) => ({
      channel: 'socket' as const,
      recipientUserId: donor._id,
      recipientEmail: typeof donor.email === 'string' ? donor.email : undefined,
      event: 'sos-created',
      status: 'sent' as const,
      createdAt: new Date(),
    }));
    alert.deliveryLogs.push(...socketLogs);

    // Push reaches donors whose app is closed — the socket only reaches open ones.
    // WhatsApp/SMS goes to every matched donor, plus a confirmation to the patient.
    const [emailResults, pushResults, donorMessages, patientMessage] = await Promise.all([
      Promise.all(
        compatibleDonors.map((donor) =>
          sendEmail({
            to: typeof donor.email === 'string' ? donor.email : '',
            subject: `SOS Alert: ${alert.bloodGroup} needed at ${alert.hospital}`,
            text: `Emergency SOS\n\nPatient: ${patient.name || 'Patient'}\nBlood Group: ${alert.bloodGroup}\nHospital: ${alert.hospital}\nPlease open ThalAI Connect and respond immediately.`,
            html: `<p><strong>Emergency SOS</strong></p><p>Hi ${escapeHtml(donor.name)},</p><p>A patient needs <strong>${escapeHtml(alert.bloodGroup)}</strong> blood at <strong>${escapeHtml(alert.hospital)}</strong>.</p>`,
          }),
        ),
      ),
      sendPushToUsers(compatibleDonors.map((d) => d._id), {
        title: `🚨 Emergency: ${alert.bloodGroup} blood needed`,
        body: `${alert.hospital} · Tap to accept or decline.`,
        data: { type: 'sos', sosId: String(alert._id), requestType: 'sos' },
        channelId: 'sos',
        categoryId: 'sos',
        ttlSeconds: Math.max(60, Math.round((alert.expiresAt.getTime() - Date.now()) / 1000)),
      }),
      Promise.all(compatibleDonors.map((donor) => sendPhoneMessage(donor.phone, sosAlertForDonor(alert, distanceToDonor(donor))))),
      sendPhoneMessage(patient.phone, sosSentToPatient(alert, compatibleDonors.length)),
    ]);

    donorMessages.forEach((result, index) => {
      alert.deliveryLogs.push(phoneLog(result, compatibleDonors[index]._id, 'sos-created'));
    });
    alert.deliveryLogs.push(phoneLog(patientMessage, patient._id, 'sos-sent-confirmation'));

    pushResults.forEach((result) => {
      alert.deliveryLogs.push({
        channel: 'push',
        recipientUserId: new mongoose.Types.ObjectId(result.userId),
        event: 'sos-created',
        status: result.status,
        reason: result.reason,
        createdAt: new Date(),
      });
    });

    emailResults.forEach((result, index) => {
      const donor = compatibleDonors[index];
      alert.deliveryLogs.push({
        channel: 'email',
        recipientUserId: donor._id,
        recipientEmail: typeof donor.email === 'string' ? donor.email : '',
        event: 'sos-created',
        status: result.ok ? 'sent' : result.skipped ? 'skipped' : 'failed',
        reason: result.reason,
        createdAt: new Date(),
      });
    });
    await alert.save();

    const emailsSent = emailResults.filter((e) => e.ok).length;
    const emailsSkipped = emailResults.filter((e) => e.skipped).length;
    const pushSent = pushResults.filter((p) => p.status === 'sent').length;

    res.status(201).json({
      success: true,
      alert,
      message: `SOS sent to ${compatibleDonors.length} compatible donors`,
      emailDelivery: {
        configured: isEmailServiceConfigured(),
        attempted: emailResults.length,
        sent: emailsSent,
        skipped: emailsSkipped,
        failed: emailResults.length - emailsSent - emailsSkipped,
      },
      pushDelivery: { attempted: pushResults.length, sent: pushSent },
    });
  } catch (error) {
    console.error('SOS create error:', error);
    res.status(500).json({ error: 'Failed to create SOS alert' });
  }
});

// Respond to SOS
router.post('/sos/respond', authMiddleware, requireRole('donor'), async (req: Request, res: Response) => {
  const parsed = SosRespondSchema.safeParse(req.body);
  if (!parsed.success) {
    const issues = parsed.error.issues ?? (parsed.error as any).errors ?? [];
    return res.status(400).json({ error: issues[0]?.message ?? 'Invalid input' });
  }
  const { sosId, response } = parsed.data;
  const donor = (req as any).user;
  const io = (req as any).io;

  try {
    const sos = await SOSAlert.findOneAndUpdate(
      {
        _id: sosId,
        status: { $in: ['active', 'dispatched'] },
        acceptedDonor: null,
        'responders.donorId': { $ne: donor._id },
        $or: [{ targetedDonor: null }, { targetedDonor: donor._id }],
      },
      {
        $push: { responders: { donorId: donor._id, response, respondedAt: new Date() } },
        ...(response === 'accepted' && { acceptedDonor: donor._id, status: 'resolved' }),
      },
      { returnDocument: 'after' },
    );

    if (!sos) {
      return res.status(400).json({ error: 'Alert already handled or expired' });
    }

    if (response === 'accepted') {
      // The donor is now committed to this donation — take them out of the
      // available-donors pool so they aren't shown/requested again until free.
      await User.findByIdAndUpdate(donor._id, { avail: 'Maybe' });

      if (sos.patientId) {
        io?.to(sos.patientId.toString()).emit('sos-accepted', {
          donorId: donor._id,
          donorName: donor.name,
          donorPhone: donor.phone,
          hospital: sos.hospital,
        });
      }
      io?.to(`sos:${sos._id.toString()}`).emit('sos-accepted', {
        donorId: donor._id,
        donorName: donor.name,
        donorPhone: donor.phone,
        hospital: sos.hospital,
      });

      if (!Array.isArray(sos.deliveryLogs)) sos.deliveryLogs = [];
      sos.deliveryLogs.push({ channel: 'socket', recipientUserId: sos.patientId || undefined, event: 'sos-accepted', status: 'sent', createdAt: new Date() });

      const patientUser = await User.findById(sos.patientId).exec();
      const patientEmail = typeof patientUser?.email === 'string' ? patientUser.email : '';
      const donorEmail = typeof donor.email === 'string' ? donor.email : '';
      const targetPatientPhone = (sos as any).contactPhone || patientUser?.phone;

      const acceptedAt = new Date();
      const [patientEmailResult, donorEmailResult, patientMessage, donorMessage] = await Promise.all([
        sendEmail({ to: patientEmail, subject: 'SOS Update: A donor accepted your request', text: `${donor.name} accepted your SOS for ${sos.bloodGroup} at ${sos.hospital}.`, html: `<p><strong>${escapeHtml(donor.name)}</strong> accepted your SOS for <strong>${escapeHtml(sos.bloodGroup)}</strong> at <strong>${escapeHtml(sos.hospital)}</strong>.</p>` }),
        sendEmail({ to: donorEmail, subject: 'SOS Accepted Confirmation', text: `Thank you ${donor.name}. You accepted an SOS for ${sos.bloodGroup} at ${sos.hospital}.`, html: `<p>Thank you ${escapeHtml(donor.name)}. You accepted an SOS for <strong>${escapeHtml(sos.bloodGroup)}</strong> at <strong>${escapeHtml(sos.hospital)}</strong>.</p>` }),
        sendPhoneMessage(targetPatientPhone, donorAcceptedToPatient(sos, donor.name, acceptedAt)),
        sendPhoneMessage(donor.phone, acceptConfirmedToDonor(sos, acceptedAt)),
      ]);

      sos.deliveryLogs.push(
        phoneLog(patientMessage, patientUser?._id, 'sos-accepted'),
        phoneLog(donorMessage, donor._id, 'sos-accepted-confirmation'),
        { channel: 'email', recipientUserId: patientUser?._id, recipientEmail: patientEmail, event: 'sos-accepted', status: patientEmailResult.ok ? 'sent' : patientEmailResult.skipped ? 'skipped' : 'failed', reason: patientEmailResult.reason, createdAt: new Date() },
        { channel: 'email', recipientUserId: donor._id, recipientEmail: donorEmail, event: 'sos-accepted-confirmation', status: donorEmailResult.ok ? 'sent' : donorEmailResult.skipped ? 'skipped' : 'failed', reason: donorEmailResult.reason, createdAt: new Date() },
      );
      await sos.save();

      return res.json({ message: 'Response recorded successfully', emailDelivery: { configured: isEmailServiceConfigured(), patientNotified: patientEmailResult.ok, donorNotified: donorEmailResult.ok } });
    }

    if (sos.targetedDonor && sos.targetedDonor.toString() === donor._id.toString()) {
      sos.status = 'expired';
    }
    await sos.save();
    res.json({ message: 'SOS request declined' });
  } catch (error) {
    console.error('SOS respond error:', error);
    res.status(500).json({ error: 'Failed to process response' });
  }
});

// Get all SOS alerts — role-restricted (issue #6)
router.get('/sos', authMiddleware, requireRole('admin', 'patient'), async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { limit, skip } = parsePagination(req);
    const query = user.role === 'patient' ? { patientId: user._id } : {};
    const alerts = await SOSAlert.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('patientId', 'name bloodGroup')
      .exec();
    res.json(alerts);
  } catch {
    res.status(500).json({ error: 'Failed to fetch SOS alerts' });
  }
});

// ─── Donor Profile ────────────────────────────────────────────────────────────
router.get('/donors/:id/profile', authMiddleware, requireRole('patient', 'admin'), async (req: Request, res: Response) => {
  try {
    const donor = await User.findOne({ _id: req.params.id, role: 'donor' })
      .select('name bloodGroup avail location lastDonated donationsCount score initials email')
      .lean().exec();
    if (!donor) return res.status(404).json({ error: 'Donor not found' });
    return res.json({
      _id: String(donor._id),
      name: donor.name,
      bloodGroup: donor.bloodGroup || 'Unknown',
      availability: donor.avail || 'Available',
      donationsCount: donor.donationsCount || 0,
      score: donor.score || 0,
      lastDonated: donor.lastDonated || null,
      initials: donor.initials || donor.name.slice(0, 2).toUpperCase(),
      location: donor.location,
      contactMasked: donor.email ? `${String(donor.email).slice(0, 3)}***` : null,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch donor profile' });
  }
});

// Nearby donors — now requires auth (issue #5)
router.get('/donors/nearby', authMiddleware, requireRole('patient', 'admin'), generalLimiter, async (req: Request, res: Response) => {
  const { lat, lng, bloodGroup, maxDistance = 10000 } = req.query;
  const latNum = Number(lat);
  const lngNum = Number(lng);
  const maxDistanceNum = Number(maxDistance);
  const requestedBloodGroup = typeof bloodGroup === 'string' && bloodGroup !== 'all'
    ? bloodGroup.toUpperCase()
    : undefined;

  if (
    !Number.isFinite(latNum) ||
    !Number.isFinite(lngNum) ||
    latNum < -90 ||
    latNum > 90 ||
    lngNum < -180 ||
    lngNum > 180
  ) {
    return res.status(400).json({ error: 'Valid lat and lng are required' });
  }

  if (!Number.isFinite(maxDistanceNum) || maxDistanceNum <= 0 || maxDistanceNum > 100000) {
    return res.status(400).json({ error: 'maxDistance must be between 1 and 100000 meters' });
  }

  if (requestedBloodGroup && !isBloodGroup(requestedBloodGroup)) {
    return res.status(400).json({ error: 'Invalid bloodGroup' });
  }
  const compatibleBloodGroup = requestedBloodGroup as BloodGroup | undefined;

  try {
    const query: any = {
      role: 'donor',
      // Only truly-available donors. A donor who accepted a request is set to
      // 'Maybe' (committed) and thus drops out of find-donors here.
      avail: 'Available',
      location: { $near: { $geometry: { type: 'Point', coordinates: [lngNum, latNum] }, $maxDistance: maxDistanceNum } },
    };

    const donors = await User.find(query).limit(20).exec();
    const compatibleDonors = compatibleBloodGroup
      ? donors.filter((donor) => isBloodGroup(donor.bloodGroup) && isCompatible(donor.bloodGroup, compatibleBloodGroup))
      : donors;

    const formattedDonors = compatibleDonors.map((d: any) => {
      const donorLat = d.location?.coordinates?.[1] || 0;
      const donorLng = d.location?.coordinates?.[0] || 0;
      const dist = calculateDistance(latNum, lngNum, donorLat, donorLng);
      const compScore = compatibleBloodGroup ? 1 : 0.8;
      const distFactor = Math.max(0, 1 - dist / (maxDistanceNum / 1000));
      const donCountFactor = Math.min(1, (d.donationsCount || 0) / 10);
      const availFactor = d.avail === 'Available' ? 1 : 0.5;
      const rawScore = 0.4 * compScore + 0.3 * distFactor + 0.2 * donCountFactor + 0.1 * availFactor;
      return {
        _id: d._id, name: d.name, bloodGroup: d.bloodGroup, location: d.location,
        distance: dist.toFixed(1), lastDonated: d.lastDonated, donationCount: d.donationsCount,
        status: d.avail, initials: d.initials, score: parseFloat((rawScore * 100).toFixed(1)),
      };
    }).sort((a, b) => b.score - a.score);

    res.json(formattedDonors);
  } catch (error) {
    console.error('Nearby error:', error);
    res.status(500).json({ error: 'Failed to fetch nearby donors' });
  }
});

// ─── Matching Routes — now requires auth (issue #4) ───────────────────────────
router.get('/match', authMiddleware, requireRole('patient', 'admin'), generalLimiter, async (req: Request, res: Response) => {
  const { bloodGroup, lat, lng } = parseQueryOrBody(req);
  if (!isBloodGroup(bloodGroup) || typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return res.status(400).json({ success: false, error: 'Invalid query. Use GET /api/match?bloodGroup=A%2B&lat=28.6139&lng=77.2090' });
  }

  try {
    const dbDonors = await User.find({ role: 'donor' }).lean().exec();
    const normalizedDonors = dbDonors.map(mapUserToDonorProfile).filter((d): d is DonorProfile => d !== null);
    const matches = matchDonors({ bloodGroup, location: { lat, lng } }, normalizedDonors);
    return res.json({ success: true, count: matches.length, source: 'database', matches });
  } catch (error) {
    console.error('Match GET error:', error);
    return res.status(500).json({ success: false, error: 'Failed to run matching engine' });
  }
});

router.post('/match', authMiddleware, requireRole('patient', 'admin'), generalLimiter, async (req: Request, res: Response) => {
  if (!isPatientInput(req.body)) {
    return res.status(400).json({ success: false, error: 'Invalid payload. Expected { bloodGroup, location: { lat, lng } }' });
  }

  try {
    const dbDonors = await User.find({ role: 'donor' }).lean().exec();
    const normalizedDonors = dbDonors.map(mapUserToDonorProfile).filter((d): d is DonorProfile => d !== null);
    const matches = matchDonors(req.body, normalizedDonors);
    return res.json({ success: true, count: matches.length, source: 'database', matches });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to run matching engine' });
  }
});

// ─── Patient Donation Request ─────────────────────────────────────────────────
router.post('/patient/donation-request', authMiddleware, requireRole('patient'), async (req: Request, res: Response) => {
  const patient = (req as any).user;
  const io = (req as any).io;
  const parsed = DonationRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    const issues = parsed.error.issues ?? (parsed.error as any).errors ?? [];
    return res.status(400).json({ error: issues[0]?.message ?? 'Invalid donation request' });
  }
  const { donorId, hospital, note } = parsed.data;

  // A patient who never shared their location still has an empty location
  // object, so check for real coordinates instead of just `patient.location`.
  const patientCoords = patient.location?.coordinates;
  if (!Array.isArray(patientCoords) || patientCoords.length < 2) {
    return res.status(400).json({ error: 'We could not detect your location. Please allow location access in your browser, reopen the dashboard, then try again.' });
  }

  try {
    const donor = await User.findOne({ _id: donorId, role: 'donor' }).exec();
    if (!donor) return res.status(404).json({ error: 'Selected donor not found' });
    if (donor.avail === 'Offline') return res.status(400).json({ error: 'Selected donor is not available' });
    if (isBloodGroup(patient.bloodGroup) && isBloodGroup(donor.bloodGroup) && !isCompatible(donor.bloodGroup, patient.bloodGroup)) {
      return res.status(400).json({ error: `${donor.bloodGroup} is not compatible with ${patient.bloodGroup}` });
    }

    // One request per donor: block a duplicate while an earlier request to this
    // same donor is still pending, or has already been accepted.
    const existingRequest = await SOSAlert.findOne({
      patientId: patient._id,
      targetedDonor: donor._id,
      requestType: 'direct',
      status: { $in: ['active', 'dispatched', 'resolved'] },
    }).exec();
    if (existingRequest) {
      return res.status(409).json({
        error: existingRequest.status === 'resolved'
          ? 'This donor has already accepted your request.'
          : 'You already have a pending request with this donor.',
      });
    }

    const requestAlert = await SOSAlert.create({
      patientId: patient._id,
      bloodGroup: patient.bloodGroup || donor.bloodGroup || 'B+',
      location: patient.location,
      hospital: hospital || 'AIIMS Delhi',
      requestType: 'direct',
      targetedDonor: donor._id,
      deliveryLogs: [],
    });

    io.to(donor._id.toString()).emit('sos-alert', { sosId: requestAlert._id, bloodGroup: requestAlert.bloodGroup, location: requestAlert.location, hospital: requestAlert.hospital, note: note || null, requestType: 'direct', patientName: patient.name });

    requestAlert.deliveryLogs.push({ channel: 'socket', recipientUserId: donor._id, recipientEmail: typeof donor.email === 'string' ? donor.email : undefined, event: 'direct-request-created', status: 'sent', createdAt: new Date() });

    const [donorEmailResult, [donorPushResult], donorMessage, patientMessage] = await Promise.all([
      sendEmail({
        to: typeof donor.email === 'string' ? donor.email : '',
        subject: `Direct Donation Request: ${requestAlert.bloodGroup} needed`,
        text: `${patient.name || 'A patient'} requested your donation support.\nHospital: ${requestAlert.hospital}\nBlood Group: ${requestAlert.bloodGroup}${note ? `\nNote: ${note}` : ''}`,
        html: `<p><strong>${escapeHtml(patient.name || 'A patient')}</strong> requested your donation support.</p><p>Hospital: <strong>${escapeHtml(requestAlert.hospital)}</strong></p><p>Blood Group: <strong>${escapeHtml(requestAlert.bloodGroup)}</strong></p>${note ? `<p>Note: ${escapeHtml(note)}</p>` : ''}`,
      }),
      sendPushToUsers([donor._id], {
        title: `${patient.name || 'A patient'} requested your help`,
        body: `${requestAlert.bloodGroup} needed at ${requestAlert.hospital}. Tap to respond.`,
        data: { type: 'sos', sosId: String(requestAlert._id), requestType: 'direct' },
        channelId: 'sos',
        categoryId: 'sos',
      }),
      sendPhoneMessage(donor.phone, directRequestForDonor(requestAlert)),
      sendPhoneMessage(patient.phone, requestSentToPatient(requestAlert, donor.name)),
    ]);

    requestAlert.deliveryLogs.push(
      phoneLog(donorMessage, donor._id, 'direct-request-created'),
      phoneLog(patientMessage, patient._id, 'direct-request-sent-confirmation'),
    );

    requestAlert.deliveryLogs.push({ channel: 'email', recipientUserId: donor._id, recipientEmail: typeof donor.email === 'string' ? donor.email : '', event: 'direct-request-created', status: donorEmailResult.ok ? 'sent' : donorEmailResult.skipped ? 'skipped' : 'failed', reason: donorEmailResult.reason, createdAt: new Date() });
    requestAlert.deliveryLogs.push({ channel: 'push', recipientUserId: donor._id, event: 'direct-request-created', status: donorPushResult.status, reason: donorPushResult.reason, createdAt: new Date() });
    await requestAlert.save();

    return res.status(201).json({ success: true, message: `Donation request sent to ${donor.name}`, requestId: requestAlert._id, emailDelivery: { configured: isEmailServiceConfigured(), sent: donorEmailResult.ok } });
  } catch {
    return res.status(500).json({ error: 'Failed to send donation request' });
  }
});

// ─── Patient Timeline ─────────────────────────────────────────────────────────
router.get('/patient/timeline', authMiddleware, requireRole('patient'), async (req: Request, res: Response) => {
  try {
    const patient = (req as any).user;
    const transfusions = (Array.isArray(patient.transfusions) ? patient.transfusions : [])
      .map((e: any) => ({ date: new Date(e.date), hb: Number(e.hb || 10), units: Number(e.units || 2), hospital: e.hospital || 'Unknown Hospital' }))
      .sort((a: any, b: any) => a.date.getTime() - b.date.getTime());

    if (transfusions.length < 2) {
      return res.json({ lastTransfusion: transfusions[0]?.date || new Date(), avgCycle: 21, nextTransfusion: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000), status: 'Due Soon', history: transfusions });
    }

    let totalDays = 0;
    for (let i = 1; i < transfusions.length; i++) {
      totalDays += (transfusions[i].date.getTime() - transfusions[i - 1].date.getTime()) / (1000 * 60 * 60 * 24);
    }
    const avgCycle = Math.max(14, Math.floor(totalDays / (transfusions.length - 1)));
    const last = transfusions[transfusions.length - 1];
    const nextDate = new Date(last.date);
    nextDate.setDate(nextDate.getDate() + avgCycle);

    res.json({ lastTransfusion: last.date, avgCycle, nextTransfusion: nextDate, status: nextDate < new Date() ? 'Overdue' : 'Due Soon', history: transfusions });
  } catch {
    res.status(500).json({ error: 'Timeline failed' });
  }
});

router.post('/patient/timeline', authMiddleware, requireRole('patient'), async (req: Request, res: Response) => {
  try {
    const parsed = TimelineEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transfusion record' });
    }
    const patient = (req as any).user;
    const { hb, units, hospital } = parsed.data;
    const newEntry = { date: new Date(), hb, units, hospital };

    await User.findByIdAndUpdate(patient._id, { $push: { transfusions: newEntry } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Failed to add timeline record' });
  }
});

// ─── Patient Appointments (now persisted in MongoDB — issue #10) ──────────────
router.get('/patient/appointments', authMiddleware, requireRole('patient'), async (req: Request, res: Response) => {
  try {
    const patient = (req as any).user;
    const freshUser = await User.findById(patient._id).exec();
    const transfusions = Array.isArray(freshUser?.transfusions) ? [...freshUser!.transfusions] : [];
    transfusions.sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const completed = transfusions.map((item: any, index: number) => ({
      id: `tx-${index}-${new Date(item.date).getTime()}`,
      date: new Date(item.date).toISOString().slice(0, 10),
      time: '10:00 AM',
      type: 'transfusion' as const,
      hospital: item.hospital || 'Unknown Hospital',
      status: 'completed' as const,
      notes: `${item.units || 2} units · Hb ${item.hb ?? 'N/A'} g/dL`,
      source: 'history',
    }));

    const planned = await Appointment.find({ patientId: patient._id }).lean().exec();

    let avgCycle = 21;
    if (transfusions.length >= 2) {
      let totalDays = 0;
      for (let i = 1; i < transfusions.length; i++) {
        totalDays += (new Date(transfusions[i].date).getTime() - new Date(transfusions[i - 1].date).getTime()) / (1000 * 60 * 60 * 24);
      }
      avgCycle = Math.max(14, Math.round(totalDays / (transfusions.length - 1)));
    }

    const lastDate = transfusions.length > 0 ? new Date(transfusions[transfusions.length - 1].date) : new Date();
    const predictedNext = new Date(lastDate);
    predictedNext.setDate(predictedNext.getDate() + avgCycle);

    const systemUpcoming = { id: `next-${String(patient._id)}`, date: predictedNext.toISOString().slice(0, 10), time: '09:30 AM', type: 'transfusion' as const, hospital: transfusions[transfusions.length - 1]?.hospital || 'AIIMS Delhi', doctor: 'Assigned by care team', notes: `Predicted based on ${avgCycle}-day cycle`, source: 'predicted' };

    const merged = [...completed, ...planned.map((p: any) => ({ id: String(p._id), date: p.date, time: p.time, type: p.type, hospital: p.hospital, doctor: p.doctor, notes: p.notes, source: p.source })), systemUpcoming]
      .map((item) => {
        const dt = new Date(`${item.date}T00:00:00`);
        const today = new Date(); today.setHours(0, 0, 0, 0);
        return { ...item, status: dt < today ? 'completed' as const : 'upcoming' as const };
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    return res.json({ avgCycle, appointments: merged });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

router.post('/patient/appointments', authMiddleware, requireRole('patient'), async (req: Request, res: Response) => {
  try {
    const parsed = AppointmentInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid appointment' });
    }
    const patient = (req as any).user;
    const { date, time, type, hospital, doctor, notes } = parsed.data;

    // All appointment types (including transfusion) are stored as PLANNED
    // appointments. We no longer fabricate a completed-transfusion record with
    // hb:10/units:2 — real values are recorded via /patient/timeline once the
    // transfusion actually happens, keeping the cycle prediction honest.
    await Appointment.create({
      patientId: patient._id,
      date, time: time || '10:00 AM', type, hospital, doctor, notes,
      source: 'planned',
    });
    return res.status(201).json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Failed to create appointment' });
  }
});

// ─── ML Prediction Proxy & Clinical Prediction Engine ────────────────────────
router.post('/patient/predictions/model', authMiddleware, requireRole('patient'), async (req: Request, res: Response) => {
  // Only known CBC fields with sensible values are forwarded to the AI service.
  const parsed = PredictionInputSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return res.status(400).json({ error: `${issue?.path.join('.') || 'input'}: ${issue?.message || 'invalid value'}` });
  }

  // 1. Attempt connection to Python ML microservice (if running)
  try {
    const ai = getAiServiceConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const upstream = await fetch(`${ai.baseUrl}/api/ml/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': ai.apiKey },
      body: JSON.stringify(parsed.data),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (upstream.ok) {
      const data = await upstream.json();
      return res.json(data);
    }
  } catch (err) {
    console.warn('Python ML service unreachable, computing prediction with clinical engine:', (err as any)?.message || err);
  }

  // 2. Fallback to in-process clinical prediction engine
  try {
    const fallbackData = computeClinicalPrediction(parsed.data);
    return res.json(fallbackData);
  } catch (err) {
    console.error('In-process prediction failed:', err);
    return res.status(500).json({ error: 'Failed to run ML prediction service' });
  }
});

router.post('/patient/predictions/build-dataset', authMiddleware, requireRole('admin'), async (_req: Request, res: Response) => {
  try {
    const ai = getAiServiceConfig();
    const upstream = await fetch(`${ai.baseUrl}/api/ml/build-dataset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': ai.apiKey },
    });
    const data = await upstream.json();
    if (!upstream.ok) return res.status(upstream.status).json(data);
    return res.json(data);
  } catch (err) {
    console.error('Dataset build proxy failed:', err);
    return res.status(500).json({ error: 'Failed to build dataset via ML service' });
  }
});

// ─── AI Chat Proxy (issue #18 — frontend now calls /api/ai/chat, not localhost) ─
router.post('/ai/chat', authMiddleware, anyRole, generalLimiter, async (req: Request, res: Response) => {
  const parsed = ChatMessageSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'message is required' });
  }
  const { message, apiKey, model } = parsed.data;

  // 1. Attempt connection to Python AI service (if running)
  try {
    const ai = getAiServiceConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const upstream = await fetch(`${ai.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': ai.apiKey },
      body: JSON.stringify({ message, apiKey, model }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (upstream.ok) {
      const data = await upstream.json();
      return res.json(data);
    }
  } catch (err) {
    console.warn('Python AI service unreachable, delegating to direct LLM or clinical engine:', (err as any)?.message || err);
  }

  // 2. Direct LLM call (Groq / OpenAI compatible)
  const effectiveApiKey =
    apiKey ||
    process.env.GROQ_API_KEY ||
    process.env.OPENAI_API_KEY ||
    '';

  const effectiveBaseUrl =
    process.env.OPENAI_BASE_URL ||
    (effectiveApiKey.startsWith('gsk_') ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1');

  const effectiveModel =
    model ||
    (effectiveApiKey.startsWith('gsk_') ? 'openai/gpt-oss-120b' : 'gpt-4o-mini');

  if (effectiveApiKey && !effectiveApiKey.startsWith('your_')) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const llmResp = await fetch(`${effectiveBaseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${effectiveApiKey}`,
        },
        body: JSON.stringify({
          model: effectiveModel,
          messages: [
            {
              role: 'system',
              content:
                'You are a helpful medical and administrative assistant for ThalAI Connect, a blood donation platform for thalassemia patients. Keep answers clear, supportive, and concise. Do not provide specific medical diagnoses — always recommend consulting a doctor for medical decisions. Format: short paragraphs or simple bullet points starting with "- ", and **bold** for key terms only. Never use tables, headings, or HTML.',
            },
            { role: 'user', content: message },
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (llmResp.ok) {
        const data: any = await llmResp.json();
        const reply = data.choices?.[0]?.message?.content;
        if (reply) {
          return res.json({ reply, mode: 'cloud' });
        }
      } else if (effectiveApiKey.startsWith('gsk_') && effectiveModel !== 'llama-3.3-70b-versatile') {
        // Fallback model on Groq if primary model is rate-limited
        const fbCtrl = new AbortController();
        const fbTimer = setTimeout(() => fbCtrl.abort(), 8000);
        const fbResp = await fetch(`${effectiveBaseUrl.replace(/\/$/, '')}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${effectiveApiKey}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              {
                role: 'system',
                content:
                  'You are a helpful medical assistant for ThalAI Connect for thalassemia patients. Keep answers clear, supportive, and concise with simple bullet points starting with "- ", and **bold** for key terms.',
              },
              { role: 'user', content: message },
            ],
          }),
          signal: fbCtrl.signal,
        });
        clearTimeout(fbTimer);
        if (fbResp.ok) {
          const fbData: any = await fbResp.json();
          const reply = fbData.choices?.[0]?.message?.content;
          if (reply) {
            return res.json({ reply, mode: 'cloud-fallback' });
          }
        }
      }
    } catch (llmErr) {
      console.warn('Direct LLM call failed or timed out:', (llmErr as any)?.message || llmErr);
    }
  }

  // 3. Clinical Assistant Engine fallback
  const clinicalReply = generateClinicalAssistantReply(message);
  return res.json({ reply: clinicalReply, mode: 'clinical-assistant' });
});

// ─── Admin SOS Delivery Logs ──────────────────────────────────────────────────
router.get('/admin/sos-delivery-logs', authMiddleware, requireRole('admin'), async (req: Request, res: Response) => {
  try {
    const alerts = await SOSAlert.find().sort({ createdAt: -1 }).limit(100).populate('patientId', 'name').populate('acceptedDonor', 'name').populate('targetedDonor', 'name').lean().exec();
    const logs = (alerts as any[]).flatMap((alert) => {
      const base = { sosId: String(alert._id), requestType: alert.requestType || 'sos', bloodGroup: alert.bloodGroup, hospital: alert.hospital || 'N/A', status: alert.status, patientName: alert.patientId?.name || 'Unknown', targetedDonorName: alert.targetedDonor?.name || null, acceptedDonorName: alert.acceptedDonor?.name || null };
      const rows = Array.isArray(alert.deliveryLogs) ? alert.deliveryLogs.map((entry: any) => ({ ...base, channel: entry.channel, event: entry.event, recipientEmail: entry.recipientEmail || null, recipientUserId: entry.recipientUserId ? String(entry.recipientUserId) : null, statusDelivery: entry.status, reason: entry.reason || null, createdAt: entry.createdAt || alert.createdAt })) : [];
      return rows.length > 0 ? rows : [{ ...base, channel: 'unknown', event: 'legacy-sos-record', recipientEmail: null, recipientUserId: null, statusDelivery: 'sent', reason: null, createdAt: alert.createdAt }];
    });
    return res.json({ count: logs.length, logs });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch SOS delivery logs' });
  }
});

export default router;
