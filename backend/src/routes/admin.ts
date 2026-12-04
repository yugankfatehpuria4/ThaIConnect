// Admin only: users, statistics, demo seed data and SOS delivery logs (/users/*, /admin/*, /seed).

import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { AdminUserUpdateSchema } from '@thalai/shared';
import Achievement from '../models/Achievement';
import Donation from '../models/Donation';
import DonorProfileModel from '../models/DonorProfile';
import SOSAlert from '../models/SOSAlert';
import User from '../models/User';
import { authMiddleware, requireRole } from '../middleware/auth';
import { parsePagination } from './helpers';

const router = Router();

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
  const admin = req.user!;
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
  if (String(req.user!._id) === id) {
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
