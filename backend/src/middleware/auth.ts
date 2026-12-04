// Sign-in for every API route: sessions, tokens, the auth cookie, and the
// guards that decide who may call a route.
//
// How a request is signed in:
//   1. The client sends a JWT (httpOnly cookie on the web, Bearer header in the apps).
//   2. authMiddleware checks the JWT, then checks that its session is still active
//      in the database (logout / password change end sessions).
//   3. The user is loaded from the database; their role comes from there, never
//      from the token or the request.
//   4. requireRole(...) on each route lets only the listed roles through.

// JWT_SECRET is read as soon as this file loads, so load .env first.
import 'dotenv/config';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose, { type Types } from 'mongoose';
import crypto from 'crypto';
import type { SessionClient } from '../models/Session';
import User from '../models/User';
import {
  SESSION_TTL_MS,
  createSession,
  findActiveSession,
  touchSession,
} from '../services/sessions';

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

// ─── Auth cookie (httpOnly — JWT is never exposed to browser JavaScript) ─────
export const AUTH_COOKIE = 'token';
const IS_PROD = process.env.NODE_ENV === 'production';

export function authCookieOptions() {
  return {
    httpOnly: true,
    secure: IS_PROD,          // require HTTPS in production
    sameSite: 'lax' as const, // API is same-origin via the Next.js proxy
    path: '/',
  };
}

// ─── Sessions ────────────────────────────────────────────────────────────────
// Every sign-in creates a server-side session (models/Session.ts). The JWT only
// carries the user id (`sub`) and the session id (`sid`); each request checks
// that the session is still active, so logout and password changes really end
// a session. The role is never read from the token, only from the database.
//
// The phone and desktop apps have no browser cookie jar, so they send
// `X-Client-Type: mobile` or `desktop` and get the JWT in the response body.
// They keep it in the OS secure store (Keychain / Keystore) and send it as a
// Bearer header. Web clients get a cookie only, never the token in the body.
const JWT_ALGORITHM = 'HS256' as const;
const JWT_ISSUER = 'thalai-connect';
const JWT_AUDIENCE = 'thalai-api';
const SOCKET_AUDIENCE = 'thalai-socket';

function clientType(req: Request): SessionClient {
  const value = req.get('x-client-type');
  return value === 'mobile' || value === 'desktop' ? value : 'web';
}

function signSessionToken(userId: unknown, sid: string, ttlMs: number): string {
  return jwt.sign({ sub: String(userId), sid, typ: 'session' }, JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: Math.floor(ttlMs / 1000),
  });
}

// Verifies a session JWT. Returns null for anything that isn't one (expired,
// wrong signature or algorithm, a socket ticket, a pre-session token, ...).
export function verifySessionToken(token: string): { userId: string; sid: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }) as any;
    if (decoded?.typ !== 'session' || typeof decoded.sub !== 'string' || typeof decoded.sid !== 'string') return null;
    return { userId: decoded.sub, sid: decoded.sid };
  } catch {
    return null;
  }
}

// Creates the session and delivers the JWT the way the calling client expects.
// Returns the token only for app clients (so it can go in the body).
export async function startSession(
  req: Request,
  res: Response,
  user: { _id: Types.ObjectId | string },
  options: { client?: SessionClient; ttlMs?: number } = {},
): Promise<string | undefined> {
  const client = options.client ?? clientType(req);
  const ttlMs = options.ttlMs ?? SESSION_TTL_MS[client];
  const session = await createSession({ userId: user._id, client, ttlMs, userAgent: req.get('user-agent') });
  const token = signSessionToken(user._id, session._id, ttlMs);
  if (client !== 'web') return token;
  res.cookie(AUTH_COOKIE, token, { ...authCookieOptions(), maxAge: ttlMs });
  return undefined;
}

export function tokenFromRequest(req: Request): string | undefined {
  // Prefer the httpOnly cookie; fall back to a Bearer header (apps, API tooling).
  const cookieToken = req.cookies?.[AUTH_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken) return cookieToken;
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) return header.slice(7).trim() || undefined;
  return undefined;
}

// Accounts made by the public SOS page (no real sign-up) have a generated
// address on this domain. Only those may be signed in from that page.
const GUEST_EMAIL_DOMAIN = '@emergency.thalai';
export function isGuestAccount(user: { email?: string | null }): boolean {
  return typeof user.email === 'string' && user.email.endsWith(GUEST_EMAIL_DOMAIN);
}

// ─── Dev auth bypass — NEVER allowed in production ───────────────────────────
const ALLOW_DEV_AUTH_BYPASS =
  process.env.ALLOW_DEV_AUTH_BYPASS === 'true' &&
  process.env.NODE_ENV !== 'production' &&
  process.env.NODE_ENV !== 'staging';
// ─── Auth Middleware ──────────────────────────────────────────────────────────
// A token was sent but is no good (ended session, deleted user, bad signature).
// Also delete the cookie, or the browser keeps sending the dead one on every
// page and each dashboard load fails until the user signs in again.
function rejectToken(res: Response, error: string) {
  clearAuthCookie(res);
  return res.status(401).json({ error });
}

export const authMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = tokenFromRequest(req);

    if (!token) {
      if (ALLOW_DEV_AUTH_BYPASS) {
        const devUserId = req.headers['x-dev-user-id'];
        if (typeof devUserId === 'string' && mongoose.Types.ObjectId.isValid(devUserId)) {
          const devUser = await User.findById(devUserId).exec();
          if (devUser) {
            req.user = devUser;
            return next();
          }
        }
      }
      return res.status(401).json({ error: 'Authorization token is required' });
    }

    // Only session tokens pass: socket tickets and old tokens without a
    // session id are refused (old ones mean signing in again once).
    const claims = verifySessionToken(token);
    if (!claims) return rejectToken(res, 'Unauthorized');
    const session = await findActiveSession(claims.sid, claims.userId);
    if (!session) return rejectToken(res, 'Your session has ended. Please sign in again.');
    const user = await User.findById(claims.userId);
    if (!user) return rejectToken(res, 'User not found');
    req.user = user;
    req.sessionId = session._id;
    touchSession(session).catch(() => undefined);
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
  const guard = (req: Request, res: Response, next: NextFunction) => {
    const user = req.user!;
    if (!user || !roles.includes(user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    return next();
  };
  return Object.assign(guard, { roles });
};

// For routes every signed-in user may call (their own profile, location, chat).
export const anyRole = requireRole('patient', 'donor', 'admin');

// Verify a short-lived Socket.IO handshake ticket (see /auth/socket-ticket).
// Returns the authenticated identity or null — the socket layer trusts this,
// never a client-supplied user id.
// The ticket names the session it was minted from, and that session must still
// be active when the socket connects.
export async function verifySocketTicket(token: string): Promise<{ id: string } | null> {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: SOCKET_AUDIENCE,
    }) as any;
    if (decoded?.typ !== 'socket' || typeof decoded.sub !== 'string' || typeof decoded.sid !== 'string') return null;
    const session = await findActiveSession(decoded.sid, decoded.sub);
    return session ? { id: decoded.sub } : null;
  } catch {
    return null;
  }
}

export function clearAuthCookie(res: Response) {
  res.clearCookie(AUTH_COOKIE, authCookieOptions());
}

// A 60-second ticket for the Socket.IO handshake, tied to the caller's session.
export function signSocketTicket(userId: unknown, sessionId: string): string {
  return jwt.sign({ sub: String(userId), sid: sessionId, typ: 'socket' }, JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    issuer: JWT_ISSUER,
    audience: SOCKET_AUDIENCE,
    expiresIn: 60,
  });
}
