import mongoose from 'mongoose';
import User from '../models/User';

// Push notifications for the donor mobile app, via Expo's push service.
//
// Expo relays to FCM (Android) and APNs (iOS), so the backend only needs the
// Expo push token each device registers (POST /api/me/push-token). No SDK is
// needed — it's one JSON endpoint. If EXPO_ACCESS_TOKEN is set (required when
// "enhanced push security" is enabled on the Expo project) it is sent as a
// Bearer token.

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_LIMIT = 100;

export type PushPayload = {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  // Android notification channel + iOS category the app registers at startup.
  // 'sos' is high-importance and carries Accept / Decline actions.
  channelId?: string;
  categoryId?: string;
  ttlSeconds?: number;
};

export type PushResult = {
  userId: string;
  status: 'sent' | 'failed' | 'skipped';
  reason?: string;
};

export function isExpoPushToken(token: unknown): token is string {
  return typeof token === 'string' && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token);
}

type ExpoTicket =
  | { status: 'ok'; id: string }
  | { status: 'error'; message: string; details?: { error?: string } };

async function postToExpo(messages: object[]): Promise<ExpoTicket[]> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  const accessToken = (process.env.EXPO_ACCESS_TOKEN || '').trim();
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(messages),
    signal: AbortSignal.timeout(8000),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: ExpoTicket[]; errors?: { message: string }[] };
  if (!res.ok || !Array.isArray(json.data)) {
    throw new Error(json.errors?.[0]?.message || `Expo push HTTP ${res.status}`);
  }
  return json.data;
}

/**
 * Sends one notification to every registered device of each user. Never throws:
 * a push outage must not break the SOS flow, which also notifies over socket
 * and email. Returns one result per user for the SOS delivery logs.
 */
export async function sendPushToUsers(
  userIds: Array<string | mongoose.Types.ObjectId>,
  payload: PushPayload,
): Promise<PushResult[]> {
  const ids = userIds.map(String);
  if (ids.length === 0) return [];

  let users: Array<{ _id: mongoose.Types.ObjectId; pushTokens?: { token: string }[] }>;
  try {
    users = await User.find({ _id: { $in: ids } }).select('+pushTokens').lean().exec() as any;
  } catch (err) {
    return ids.map((userId) => ({ userId, status: 'failed' as const, reason: 'token lookup failed' }));
  }

  const tokensByUser = new Map<string, string[]>();
  for (const u of users) {
    const tokens = (u.pushTokens || []).map((t) => t.token).filter(isExpoPushToken);
    tokensByUser.set(String(u._id), tokens);
  }

  // One message per device, remembering which user each one belongs to.
  const outgoing: Array<{ userId: string; token: string }> = [];
  for (const userId of ids) {
    for (const token of tokensByUser.get(userId) || []) outgoing.push({ userId, token });
  }

  const deliveredTo = new Set<string>();
  const failureReason = new Map<string, string>();
  const deadTokens: string[] = [];

  for (let i = 0; i < outgoing.length; i += EXPO_BATCH_LIMIT) {
    const batch = outgoing.slice(i, i + EXPO_BATCH_LIMIT);
    const messages = batch.map(({ token }) => ({
      to: token,
      title: payload.title,
      body: payload.body,
      data: payload.data || {},
      sound: 'default',
      priority: 'high',
      channelId: payload.channelId,
      categoryId: payload.categoryId,
      ttl: payload.ttlSeconds,
    }));

    try {
      const tickets = await postToExpo(messages);
      tickets.forEach((ticket, index) => {
        const { userId, token } = batch[index];
        if (ticket.status === 'ok') {
          deliveredTo.add(userId);
        } else {
          failureReason.set(userId, ticket.details?.error || ticket.message);
          if (ticket.details?.error === 'DeviceNotRegistered') deadTokens.push(token);
        }
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'push request failed';
      batch.forEach(({ userId }) => failureReason.set(userId, reason));
    }
  }

  // The app was uninstalled or the token rotated — stop sending to it.
  if (deadTokens.length > 0) {
    await User.updateMany(
      { 'pushTokens.token': { $in: deadTokens } },
      { $pull: { pushTokens: { token: { $in: deadTokens } } } },
    ).exec().catch(() => undefined);
  }

  return ids.map((userId) => {
    if (deliveredTo.has(userId)) return { userId, status: 'sent' as const };
    if ((tokensByUser.get(userId) || []).length === 0) {
      return { userId, status: 'skipped' as const, reason: 'no registered device' };
    }
    return { userId, status: 'failed' as const, reason: failureReason.get(userId) || 'unknown' };
  });
}
