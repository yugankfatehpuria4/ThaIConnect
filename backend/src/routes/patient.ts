// Patient tools: direct donation requests, transfusion timeline, appointments, predictions (/patient/*).

import { Router, type Request, type Response } from 'express';
import {
  AppointmentInputSchema,
  PredictionInputSchema,
  TimelineEntrySchema,
  isCompatible,
} from '@thalai/shared';
import Appointment from '../models/Appointment';
import SOSAlert from '../models/SOSAlert';
import User from '../models/User';
import { computeClinicalPrediction } from '../services/clinicalPrediction';
import { isEmailServiceConfigured, sendEmail } from '../services/emailService';
import { sendPhoneMessage } from '../services/notify';
import { sendPushToUsers } from '../services/push';
import { directRequestForDonor, requestSentToPatient } from '../services/sosMessages';
import { authMiddleware, requireRole } from '../middleware/auth';
import {
  DonationRequestSchema,
  escapeHtml,
  getAiServiceConfig,
  isBloodGroup,
  phoneLog,
} from './helpers';

const router = Router();

// ─── Patient Donation Request ─────────────────────────────────────────────────
router.post('/patient/donation-request', authMiddleware, requireRole('patient'), async (req: Request, res: Response) => {
  const patient = req.user!;
  const io = req.io;
  const parsed = DonationRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    const issues = parsed.error.issues;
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

    io?.to(donor._id.toString()).emit('sos-alert', { sosId: requestAlert._id, bloodGroup: requestAlert.bloodGroup, location: requestAlert.location, hospital: requestAlert.hospital, note: note || null, requestType: 'direct', patientName: patient.name });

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
    const patient = req.user!;
    const transfusions = (Array.isArray(patient.transfusions) ? patient.transfusions : [])
      .map((e: any) => ({ date: new Date(e.date), hb: Number(e.hb || 10), units: Number(e.units || 2), hospital: e.hospital || 'Unknown Hospital' }))
      .sort((a: any, b: any) => a.date.getTime() - b.date.getTime());

    // Nothing recorded: no made-up dates, the page asks for the first record.
    if (transfusions.length === 0) {
      return res.json({ lastTransfusion: null, avgCycle: null, nextTransfusion: null, estimated: false, status: 'No records', history: [] });
    }
    // One record: the usual 21-day cycle from that date, marked as an estimate.
    if (transfusions.length === 1) {
      const next = new Date(transfusions[0].date.getTime() + 21 * 24 * 60 * 60 * 1000);
      return res.json({ lastTransfusion: transfusions[0].date, avgCycle: 21, nextTransfusion: next, estimated: true, status: next < new Date() ? 'Overdue' : 'Due Soon', history: transfusions });
    }

    let totalDays = 0;
    for (let i = 1; i < transfusions.length; i++) {
      totalDays += (transfusions[i].date.getTime() - transfusions[i - 1].date.getTime()) / (1000 * 60 * 60 * 24);
    }
    const avgCycle = Math.max(14, Math.floor(totalDays / (transfusions.length - 1)));
    const last = transfusions[transfusions.length - 1];
    const nextDate = new Date(last.date);
    nextDate.setDate(nextDate.getDate() + avgCycle);

    res.json({ lastTransfusion: last.date, avgCycle, nextTransfusion: nextDate, estimated: false, status: nextDate < new Date() ? 'Overdue' : 'Due Soon', history: transfusions });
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
    const patient = req.user!;
    const { hb, units, hospital, date } = parsed.data;
    const newEntry = { date: date ? new Date(date) : new Date(), hb, units, hospital };

    await User.findByIdAndUpdate(patient._id, { $push: { transfusions: newEntry } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Failed to add timeline record' });
  }
});

// ─── Patient Appointments (now persisted in MongoDB — issue #10) ──────────────
router.get('/patient/appointments', authMiddleware, requireRole('patient'), async (req: Request, res: Response) => {
  try {
    const patient = req.user!;
    const freshUser = await User.findById(patient._id).exec();
    const transfusions = Array.isArray(freshUser?.transfusions) ? [...freshUser!.transfusions] : [];
    transfusions.sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const completed = transfusions.map((item: any, index: number) => ({
      id: `tx-${index}-${new Date(item.date).getTime()}`,
      date: new Date(item.date).toISOString().slice(0, 10),
      time: '',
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

    // The next transfusion is predicted only from a real last one, never from today.
    const last = transfusions[transfusions.length - 1] as any;
    const predicted = [];
    if (last) {
      const predictedNext = new Date(last.date);
      predictedNext.setDate(predictedNext.getDate() + avgCycle);
      predicted.push({ id: `next-${String(patient._id)}`, date: predictedNext.toISOString().slice(0, 10), time: '', type: 'transfusion' as const, hospital: last.hospital || '', doctor: '', notes: `Predicted from your ${avgCycle}-day cycle`, source: 'predicted' });
    }

    const merged = [...completed, ...planned.map((p: any) => ({ id: String(p._id), date: p.date, time: p.time, type: p.type, hospital: p.hospital, doctor: p.doctor, notes: p.notes, source: p.source })), ...predicted]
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
    const patient = req.user!;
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

export default router;
