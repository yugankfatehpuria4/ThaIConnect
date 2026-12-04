// Accounts: sign-up, sign-in, sessions, password, and the signed-in user's own profile (/auth/*, /me/*).

import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcrypt';
import {
  ChangePasswordSchema,
  LocationSchema,
  LoginSchema,
  ProfileUpdateSchema,
  PushTokenRemoveSchema,
  PushTokenSchema,
  RegisterSchema,
} from '@thalai/shared';
import User from '../models/User';
import { listActiveSessions, revokeOtherSessions, revokeSession } from '../services/sessions';
import {
  anyRole,
  authMiddleware,
  clearAuthCookie,
  requireRole,
  signSocketTicket,
  startSession,
  tokenFromRequest,
  verifySessionToken,
} from '../middleware/auth';
import { authLimiter, generalLimiter } from '../middleware/rateLimits';

const router = Router();

// ─── Login lockout ───────────────────────────────────────────────────────────
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
// bcrypt hash (cost 12) of a random string. Unknown emails are compared against
// it so they take as long as a wrong password and don't reveal which accounts exist.
const LOCKED_MESSAGE = 'Too many failed sign-in attempts. Try again in 15 minutes.';
const DUMMY_PASSWORD_HASH = '$2b$12$adHjjeGtAW3KJFXqpxFYweNXNzuYx8UnYXrb0IaVnsZNiNDl.xBdC';
// ─── Auth Routes ──────────────────────────────────────────────────────────────

// Register — admin role blocked from self-registration
router.post('/auth/register', authLimiter, async (req: Request, res: Response) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    const issues = parsed.error.issues;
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

    const token = await startSession(req, res, newUser);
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
    const user = await User.findOne({ email: email.toLowerCase() })
      .select('+failedLoginAttempts +lockUntil')
      .exec();
    if (!user || !user.password) {
      // Same bcrypt cost as a real check, so timing doesn't reveal the account.
      await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      return res.status(429).json({ error: LOCKED_MESSAGE });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      const attempts = (user.lockUntil ? 0 : user.failedLoginAttempts ?? 0) + 1;
      const locked = attempts >= MAX_FAILED_LOGINS;
      await User.updateOne(
        { _id: user._id },
        locked
          ? { $set: { failedLoginAttempts: 0, lockUntil: new Date(Date.now() + LOCKOUT_MS) } }
          : { $set: { failedLoginAttempts: attempts, lockUntil: null } },
      ).exec();
      if (locked) return res.status(429).json({ error: LOCKED_MESSAGE });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.failedLoginAttempts || user.lockUntil) {
      await User.updateOne({ _id: user._id }, { $set: { failedLoginAttempts: 0, lockUntil: null } }).exec();
    }

    const token = await startSession(req, res, user);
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

// Logout — ends the server-side session and clears the cookie. Public on
// purpose: an expired or missing token must still be able to "log out".
router.post('/auth/logout', async (req: Request, res: Response) => {
  const token = tokenFromRequest(req);
  const claims = token ? verifySessionToken(token) : null;
  if (claims) {
    await revokeSession(claims.sid, claims.userId).catch((err) => console.error('Logout revoke failed:', err));
  }
  clearAuthCookie(res);
  return res.json({ message: 'Logged out' });
});

// Change password — needs the current one. Every other session of the user
// ends; this one stays signed in.
router.post('/auth/password', authMiddleware, anyRole, authLimiter, async (req: Request, res: Response) => {
  const parsed = ChangePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
  }
  const user = req.user!;
  const sessionId = req.sessionId!;
  try {
    const record = await User.findById(user._id).select('+password').exec();
    if (!record?.password || !(await bcrypt.compare(parsed.data.currentPassword, record.password))) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    const hashed = await bcrypt.hash(parsed.data.newPassword, 12);
    await User.updateOne(
      { _id: user._id },
      { $set: { password: hashed, passwordChangedAt: new Date(), failedLoginAttempts: 0, lockUntil: null } },
    ).exec();
    const signedOut = await revokeOtherSessions(user._id, sessionId);
    return res.json({ message: 'Password changed', otherSessionsSignedOut: signedOut });
  } catch (error) {
    console.error('Change password error:', error);
    return res.status(500).json({ error: 'Failed to change password' });
  }
});

// Your own signed-in devices and browsers.
router.get('/auth/sessions', authMiddleware, anyRole, async (req: Request, res: Response) => {
  const user = req.user!;
  const sessionId = req.sessionId!;
  try {
    const sessions = await listActiveSessions(user._id);
    return res.json({
      sessions: sessions.map((s) => ({
        id: s._id,
        client: s.client,
        userAgent: s.userAgent ?? null,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        expiresAt: s.expiresAt,
        current: s._id === sessionId,
      })),
    });
  } catch (error) {
    console.error('List sessions error:', error);
    return res.status(500).json({ error: 'Failed to load sessions' });
  }
});

// Sign out one of your own devices. Someone else's session id gives a 404.
router.delete('/auth/sessions/:sid', authMiddleware, anyRole, async (req: Request, res: Response) => {
  const user = req.user!;
  const sessionId = req.sessionId!;
  const sid = String(req.params.sid ?? '');
  if (!sid || sid.length > 100) return res.status(400).json({ error: 'Invalid session id' });
  try {
    const revoked = await revokeSession(sid, user._id);
    if (!revoked) return res.status(404).json({ error: 'Session not found' });
    if (sid === sessionId) clearAuthCookie(res);
    return res.json({ message: 'Session signed out', current: sid === sessionId });
  } catch (error) {
    console.error('Revoke session error:', error);
    return res.status(500).json({ error: 'Failed to sign out session' });
  }
});

// Current session — lets the frontend confirm auth and fetch the user record
// without any token living in JavaScript.
router.get('/auth/me', authMiddleware, anyRole, (req: Request, res: Response) => {
  const user = req.user!;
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
  const user = req.user!;
  const sessionId = req.sessionId!;
  const ticket = signSocketTicket(user._id, sessionId!);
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
  const user = req.user!;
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
  const user = req.user!;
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
  const user = req.user!;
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
  const user = req.user!;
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

export default router;
