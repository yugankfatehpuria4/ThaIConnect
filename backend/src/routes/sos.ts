// Emergency SOS: the public no-login SOS, the signed-in SOS, donor responses and SOS lists (/sos/*).

import { Router, type Request, type Response } from 'express';
import mongoose, { type HydratedDocument } from 'mongoose';
import crypto from 'crypto';
import {
  SOCKET_EVENTS,
  SosCreateSchema,
  SosPublicCreateSchema,
  isCompatible,
  normalizePhone,
} from '@thalai/shared';
import SOSAlert, { type ISOSAlert } from '../models/SOSAlert';
import User from '../models/User';
import Donation from '../models/Donation';
import DonorProfile from '../models/DonorProfile';
import { isEmailServiceConfigured, sendEmail } from '../services/emailService';
import { sendPhoneMessage } from '../services/notify';
import { sendPushToUsers } from '../services/push';
import { scoreDonorUser } from '../services/scoring';
import {
  acceptConfirmedToDonor,
  donorAcceptedToPatient,
  sosAlertForDonor,
  sosSentToPatient,
} from '../services/sosMessages';
import { BloodGroup } from '../types/matching';
import { calculateDistance } from '../utils/haversine';
import { authMiddleware, isGuestAccount, requireRole, startSession } from '../middleware/auth';
import { sosLimiter } from '../middleware/rateLimits';
import { SosRespondSchema, eligibleToDonateFilter, escapeHtml, isBloodGroup, parsePagination, phoneLog } from './helpers';

const router = Router();

// ─── Shared by both SOS routes ────────────────────────────────────────────────

// Available donors who can give to this blood group: within 15 km, or within
// 50 km if nobody is that close. Best-ranked first (services/scoring.ts), at most 5.
async function findSosDonors(lng: number, lat: number, bloodGroup: BloodGroup) {
  const within = (meters: number) =>
    User.find({
      role: 'donor',
      avail: 'Available',
      ...eligibleToDonateFilter(),
      location: { $near: { $geometry: { type: 'Point', coordinates: [lng, lat] }, $maxDistance: meters } },
    }).limit(25).exec();

  let donors = await within(15000);
  if (donors.length === 0) donors = await within(50000);

  const origin = { location: { type: 'Point', coordinates: [lng, lat] } };
  return donors
    .filter((donor) => isBloodGroup(donor.bloodGroup) && isCompatible(donor.bloodGroup, bloodGroup))
    .sort((a, b) => scoreDonorUser(b, origin) - scoreDonorUser(a, origin))
    .slice(0, 5);
}

type SosDonor = Awaited<ReturnType<typeof findSosDonors>>[number];
type SosDocument = HydratedDocument<ISOSAlert>;

// Shows the SOS straight away in each donor's open app or browser, and records it in the SOS log.
function alertDonorsLive(
  io: Request["io"],
  alert: SosDocument,
  donors: SosDonor[],
  details: { patientName: string; contactPhone?: string; patientAge?: number; isGuest: boolean },
) {
  for (const donor of donors) {
    io?.to(String(donor._id)).emit('sos-alert', {
      sosId: alert._id,
      bloodGroup: alert.bloodGroup,
      location: alert.location,
      hospital: alert.hospital,
      emergencyReason: alert.emergencyReason,
      requestType: 'sos',
      ...details,
    });
    alert.deliveryLogs.push({
      channel: 'socket',
      recipientUserId: donor._id,
      recipientEmail: typeof donor.email === 'string' ? donor.email : undefined,
      event: 'sos-created',
      status: 'sent',
      createdAt: new Date(),
    });
  }
}

// Distance in km from the SOS to a donor, or null if the donor has no location.
function kmFrom(lat: number, lng: number, donor: SosDonor): number | null {
  const coords = donor.location?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  return calculateDistance(lat, lng, coords[1], coords[0]);
}

// Reaches donors whose app is closed: push notification, email and WhatsApp/SMS,
// each recorded in the SOS log. Returns the push and email results for the response.
async function notifyDonorsOffline(alert: SosDocument, donors: SosDonor[], sosLat: number, sosLng: number) {
  const [emailResults, pushResults, donorMessages] = await Promise.all([
    Promise.all(
      donors.map((donor) =>
        sendEmail({
          to: typeof donor.email === 'string' ? donor.email : '',
          subject: `SOS Alert: ${alert.bloodGroup} needed at ${alert.hospital}`,
          text: `Emergency SOS\n\nPatient: ${alert.patientName || 'Patient'}\nBlood Group: ${alert.bloodGroup}\nHospital: ${alert.hospital}\nPlease open ThalAI Connect and respond immediately.`,
          html: `<p><strong>Emergency SOS</strong></p><p>Hi ${escapeHtml(donor.name)},</p><p>A patient needs <strong>${escapeHtml(alert.bloodGroup)}</strong> blood at <strong>${escapeHtml(alert.hospital)}</strong>.</p>`,
        }),
      ),
    ),
    sendPushToUsers(donors.map((d) => d._id), {
      title: `🚨 Emergency: ${alert.bloodGroup} blood needed`,
      body: `${alert.hospital} · Tap to accept or decline.`,
      data: { type: 'sos', sosId: String(alert._id), requestType: 'sos' },
      channelId: 'sos',
      categoryId: 'sos',
      ttlSeconds: Math.max(60, Math.round((alert.expiresAt.getTime() - Date.now()) / 1000)),
    }),
    Promise.all(donors.map((donor) => sendPhoneMessage(donor.phone, sosAlertForDonor(alert, kmFrom(sosLat, sosLng, donor))))),
  ]);

  donorMessages.forEach((result, index) => {
    alert.deliveryLogs.push(phoneLog(result, donors[index]._id, 'sos-created'));
  });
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
    const donor = donors[index];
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
  return { emailResults, pushResults };
}

// ─── SOS Routes ───────────────────────────────────────────────────────────────

// Public Emergency SOS (No Login / Credentials Required)
router.post('/sos/public', sosLimiter, async (req: Request, res: Response) => {
  const io = req.io;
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
    } else if (isGuestAccount(guestUser)) {
      await User.findByIdAndUpdate(guestUser._id, {
        name: patientName,
        bloodGroup,
        location: { type: 'Point', coordinates: [lng, lat] },
      });
    }
    // A real, registered patient owns this phone number. Anyone can type a
    // phone number here, so the SOS still goes out, but the caller is NOT
    // signed in to that account and its profile is left untouched.
    const canSignInAsGuest = isGuestAccount(guestUser);

    const compatibleDonors = await findSosDonors(lng, lat, bloodGroup);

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

    alertDonorsLive(io, alert, compatibleDonors, { patientName, contactPhone: normalizedPhone, patientAge, isGuest: true });

    // Guest session so the caller can follow responses live (guest accounts only).
    if (canSignInAsGuest) {
      await startSession(req, res, guestUser, { client: 'web', ttlMs: 12 * 60 * 60 * 1000 });
    }

    const [, patientMessage] = await Promise.all([
      notifyDonorsOffline(alert, compatibleDonors, lat, lng),
      sendPhoneMessage(normalizedPhone, sosSentToPatient(alert, compatibleDonors.length)),
    ]);
    alert.deliveryLogs.push(phoneLog(patientMessage, guestUser._id, 'sos-sent-confirmation'));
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
  const patient = req.user!;
  const io = req.io;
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
    const { lat: bodyLat, lng: bodyLng } = parsed.data;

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

    const compatibleDonors = await findSosDonors(patientLng, patientLat, bloodNeeded);

    const patientName = parsed.data.patientName || patient.name || 'Patient';
    const contactPhone = parsed.data.phone || patient.phone || undefined;
    const patientAge = parsed.data.patientAge ?? patient.age;
    const emergencyReason = parsed.data.emergencyReason;
    const hospital = parsed.data.hospital || 'Nearest Emergency Center';

    const alert = await SOSAlert.create({
      patientId: patient._id,
      bloodGroup: bloodNeeded,
      location: { type: 'Point', coordinates: [patientLng, patientLat] },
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

    alertDonorsLive(io, alert, compatibleDonors, { patientName, contactPhone, patientAge, isGuest: false });

    // If nobody accepts, services/sosSweeper.ts widens the search at alert.escalateAt.

    const [{ emailResults, pushResults }, patientMessage] = await Promise.all([
      notifyDonorsOffline(alert, compatibleDonors, patientLat, patientLng),
      sendPhoneMessage(patient.phone, sosSentToPatient(alert, compatibleDonors.length)),
    ]);
    alert.deliveryLogs.push(phoneLog(patientMessage, patient._id, 'sos-sent-confirmation'));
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
    const issues = parsed.error.issues;
    return res.status(400).json({ error: issues[0]?.message ?? 'Invalid input' });
  }
  const { sosId, response } = parsed.data;
  const donor = req.user!;
  const io = req.io;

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

    // The donor's response rate and points (donor dashboard, leaderboard).
    await DonorProfile.updateOne(
      { userId: donor._id },
      { $inc: { 'responseStats.totalSOS': 1, 'responseStats.acceptedSOS': response === 'accepted' ? 1 : 0, impactPoints: response === 'accepted' ? 20 : 0 } },
      { upsert: true },
    );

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
      const targetPatientPhone = sos.contactPhone || patientUser?.phone;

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

// The patient confirms the accepted donor really donated. This is what records
// the donation: the donor's history, totals, last-donation date and points.
router.post('/sos/:id/complete', authMiddleware, requireRole('patient'), async (req: Request, res: Response) => {
  const id = String(req.params.id);
  if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: 'Invalid SOS id' });
  const patient = req.user!;

  try {
    // Only the patient's own SOS, only once, and only after a donor accepted it.
    const sos = await SOSAlert.findOneAndUpdate(
      { _id: id, patientId: patient._id, status: 'resolved', acceptedDonor: { $ne: null } },
      { $set: { status: 'completed', completedAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!sos) {
      // Already confirmed (e.g. a second tap): that's fine, it's recorded once.
      const already = await SOSAlert.findOne({ _id: id, patientId: patient._id, status: 'completed' }).exec();
      if (already) return res.json({ message: 'Donation already recorded. Thank you!' });
      return res.status(400).json({ error: 'Only an SOS a donor has accepted can be marked as donated.' });
    }

    const donatedAt = new Date();
    const donation = await Donation.create({
      donorId: sos.acceptedDonor,
      date: donatedAt,
      location: sos.hospital || 'Hospital',
      hospitalName: sos.hospital,
      type: 'Whole blood',
      recipientType: sos.requestType === 'direct' ? 'Thalassemia patient' : 'Emergency SOS',
      status: 'Completed',
      unitsDonated: 1,
      verified: true,
    });
    await DonorProfile.updateOne(
      { userId: sos.acceptedDonor },
      { $inc: { totalDonations: 1, impactPoints: 100 }, $set: { lastDonationDate: donatedAt } },
      { upsert: true },
    );
    // Back to Available: the 90-day rule (eligibleToDonateFilter) keeps them out of matches until they may donate again.
    await User.updateOne({ _id: sos.acceptedDonor }, { $inc: { donationsCount: 1 }, $set: { lastDonated: donatedAt, avail: 'Available' } });

    req.io?.to(String(sos.acceptedDonor)).emit(SOCKET_EVENTS.DONATION_RECORDED, { sosId: sos._id, hospital: sos.hospital });
    return res.json({ message: 'Donation recorded. Thank you!', donationId: donation._id });
  } catch (error) {
    console.error('SOS complete error:', error);
    return res.status(500).json({ error: 'Failed to record the donation' });
  }
});

// Get all SOS alerts — role-restricted (issue #6)
router.get('/sos', authMiddleware, requireRole('admin', 'patient'), async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { limit, skip } = parsePagination(req);
    const query = user.role === 'patient' ? { patientId: user._id } : {};
    const alerts = await SOSAlert.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('patientId', 'name bloodGroup')
      .populate('acceptedDonor', 'name phone bloodGroup')
      .exec();
    res.json(alerts);
  } catch {
    res.status(500).json({ error: 'Failed to fetch SOS alerts' });
  }
});

export default router;
