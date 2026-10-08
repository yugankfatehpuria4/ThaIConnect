import mongoose from 'mongoose';
import SOSAlert from '../models/SOSAlert';
import User from '../models/User';
import { sendPhoneMessage } from './notify';
import { sosExpiredToPatient } from './sosMessages';
import { logger } from '../utils/logger';

// Persistent SOS auto-escalation.
//
// The old design used an in-process `setTimeout` per alert, so a server restart
// within the window silently dropped the escalation — unacceptable for a medical
// emergency. Escalation state now lives on the SOSAlert document (`escalateAt`,
// `escalated`) and this sweeper reconciles it on a fixed interval, so pending
// escalations survive restarts and multiple instances converge on the same DB.

let timer: ReturnType<typeof setInterval> | null = null;
let dbWasDown = false;

// One concise line per failure instead of a full driver stack trace every 15s.
// A network/DNS drop (e.g. the machine sleeping, Wi-Fi reconnecting) is
// expected and self-healing — Mongoose reconnects on its own.
function logSweepError(err: unknown) {
  const e = err as { name?: string; message?: string };
  const transient = /MongoNetworkError|MongoServerSelectionError|ENOTFOUND|ECONNRESET|ETIMEDOUT/.test(`${e?.name} ${e?.message}`);
  const summary = `${e?.name || 'Error'}: ${String(e?.message || err).split('\n')[0].slice(0, 200)}`;
  if (transient) logger.warn('SOS sweep skipped — database temporarily unreachable', { error: summary });
  else logger.error('SOS sweep failed', { error: err instanceof Error ? err.stack : summary });
}

export async function runSosSweep(): Promise<void> {
  const now = new Date();

  // 1. Escalate active, not-yet-escalated alerts whose escalateAt has passed.
  const toEscalate = await SOSAlert.find({
    status: 'active',
    escalated: false,
    escalateAt: { $lte: now },
  }).limit(50).exec();

  for (const sos of toEscalate) {
    try {
      const hospitalPhone = (process.env.HOSPITAL_PHONE || '').trim();
      if (hospitalPhone) {
        await sendPhoneMessage(
          hospitalPhone,
          `Emergency blood (${sos.bloodGroup}) required at ${sos.hospital || 'the requested hospital'}. No donor has accepted yet — please help arrange a unit.`,
        );
      }
      // Mark escalated regardless of whether a hospital phone is configured, so
      // we don't re-attempt every tick. (No phone configured => nothing to send.)
      sos.escalated = true;
      await sos.save();
    } catch (err) {
      console.error(`SOS escalation failed for ${String(sos._id)}:`, err);
      // leave escalated=false so the next sweep retries.
    }
  }

  // 2. Expire active alerts that nobody accepted before expiresAt, and tell the
  //    patient. Each alert is claimed with one atomic update, so a patient is
  //    messaged once even if two servers run the sweeper. Expired alerts are
  //    kept (not deleted) as part of the medical/audit trail.
  for (let i = 0; i < 50; i++) {
    const expired = await SOSAlert.findOneAndUpdate(
      { status: 'active', expiresAt: { $lte: now } },
      { $set: { status: 'expired' } },
      { returnDocument: 'after' },
    ).exec();
    if (!expired) break;

    try {
      const patient = expired.patientId ? await User.findById(expired.patientId).select('phone').exec() : null;
      const result = await sendPhoneMessage(patient?.phone, sosExpiredToPatient(expired, Boolean(expired.escalated)));
      expired.deliveryLogs.push({
        channel: result.channel,
        recipientUserId: expired.patientId || undefined,
        event: 'sos-expired',
        status: result.status,
        reason: result.reason,
        createdAt: new Date(),
      });
      await expired.save();
    } catch (err) {
      console.error(`Could not notify the patient about expired SOS ${String(expired._id)}:`, err);
    }
  }
}

export function startSosSweeper(intervalMs = 15000): void {
  if (timer) return;
  timer = setInterval(() => {
    // Don't queue queries against a dropped connection; resume when it's back.
    if (mongoose.connection.readyState !== 1) {
      if (!dbWasDown) logger.warn('SOS sweeper paused — waiting for the database connection');
      dbWasDown = true;
      return;
    }
    if (dbWasDown) logger.info('SOS sweeper resumed — database reconnected');
    dbWasDown = false;
    void runSosSweep().catch(logSweepError);
  }, intervalMs);
  // Don't keep the event loop alive just for the sweeper.
  if (typeof (timer as any).unref === 'function') (timer as any).unref();
  console.log(`🔁 SOS escalation sweeper started (every ${intervalMs / 1000}s)`);
}

export function stopSosSweeper(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
