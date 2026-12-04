import crypto from 'crypto';
import type { Types } from 'mongoose';
import Session, { type SessionClient } from '../models/Session';

type UserId = Types.ObjectId | string;

// How long a session lasts per client. Web follows the 24h cookie; the phone
// and desktop apps stay signed in for 30 days so a donor stays reachable.
export const SESSION_TTL_MS: Record<SessionClient, number> = {
  web: 24 * 60 * 60 * 1000,
  desktop: 30 * 24 * 60 * 60 * 1000,
  mobile: 30 * 24 * 60 * 60 * 1000,
};

// lastSeenAt is only written when it is older than this, so a busy client
// doesn't cause a database write on every request.
const LAST_SEEN_RESOLUTION_MS = 5 * 60 * 1000;

export function newSessionId(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export async function createSession(input: {
  userId: UserId;
  client: SessionClient;
  userAgent?: string;
  ttlMs?: number;
}) {
  const now = new Date();
  const ttl = input.ttlMs ?? SESSION_TTL_MS[input.client];
  return Session.create({
    _id: newSessionId(),
    userId: input.userId,
    client: input.client,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + ttl),
    userAgent: input.userAgent?.slice(0, 300),
  });
}

// Returns the session only if it exists, belongs to the user, is not revoked
// and has not expired.
export async function findActiveSession(sid: unknown, userId: UserId) {
  if (typeof sid !== 'string' || !sid) return null;
  const session = await Session.findById(sid).exec();
  if (!session) return null;
  if (String(session.userId) !== String(userId)) return null;
  if (session.revokedAt) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;
  return session;
}

export async function touchSession(session: { _id: string; lastSeenAt?: Date }) {
  const last = session.lastSeenAt ? new Date(session.lastSeenAt).getTime() : 0;
  if (Date.now() - last < LAST_SEEN_RESOLUTION_MS) return;
  await Session.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date() } }).exec();
}

export async function revokeSession(sid: string, userId?: UserId) {
  const filter: Record<string, unknown> = { _id: sid, revokedAt: null };
  if (userId !== undefined) filter.userId = userId;
  const result = await Session.updateOne(filter, { $set: { revokedAt: new Date() } }).exec();
  return result.modifiedCount > 0;
}

// Ends every session of a user except (optionally) the one making the request.
export async function revokeOtherSessions(userId: UserId, keepSid?: string) {
  const filter: Record<string, unknown> = { userId, revokedAt: null };
  if (keepSid) filter._id = { $ne: keepSid };
  const result = await Session.updateMany(filter, { $set: { revokedAt: new Date() } }).exec();
  return result.modifiedCount;
}

export async function listActiveSessions(userId: UserId) {
  return Session.find({ userId, revokedAt: null, expiresAt: { $gt: new Date() } })
    .sort({ lastSeenAt: -1 })
    .lean()
    .exec();
}
