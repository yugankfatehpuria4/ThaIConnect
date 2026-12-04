import request from 'supertest';
import express from 'express';

// The patient confirms the donation; that records it for the donor.

jest.mock('../models/User', () => ({ findById: jest.fn(), updateOne: jest.fn() }));
jest.mock('../models/SOSAlert', () => ({ findOneAndUpdate: jest.fn(), findOne: jest.fn() }));
jest.mock('../models/Donation', () => ({ create: jest.fn() }));
jest.mock('../models/DonorProfile', () => ({ updateOne: jest.fn() }));
jest.mock('../models/Appointment', () => ({}));
jest.mock('../services/sessions', () => ({
  SESSION_TTL_MS: { web: 1, desktop: 1, mobile: 1 },
  createSession: jest.fn(),
  findActiveSession: jest.fn().mockResolvedValue({ _id: 'sid1', lastSeenAt: new Date() }),
  touchSession: jest.fn().mockResolvedValue(undefined),
  revokeSession: jest.fn(),
  revokeOtherSessions: jest.fn(),
  listActiveSessions: jest.fn(),
}));
jest.mock('jsonwebtoken', () => ({ sign: jest.fn(), verify: jest.fn().mockReturnValue({ sub: 'p1', sid: 'sid1', typ: 'session' }) }));

import apiRoutes from '../routes/api';

const User = require('../models/User');
const SOSAlert = require('../models/SOSAlert');
const Donation = require('../models/Donation');
const DonorProfile = require('../models/DonorProfile');

const app = express();
app.use((req: any, _res, next) => { req.io = { to: () => ({ emit: jest.fn() }) }; next(); });
app.use('/api', apiRoutes);

const sosId = '0123456789abcdef01234567';
const donorId = 'abcdefabcdefabcdefabcdef';

beforeEach(() => {
  jest.clearAllMocks();
  User.findById.mockResolvedValue({ _id: 'p1', role: 'patient' });
  User.updateOne.mockResolvedValue({});
  DonorProfile.updateOne.mockResolvedValue({});
  Donation.create.mockResolvedValue({ _id: 'd1' });
});

const complete = () => request(app).post(`/api/sos/${sosId}/complete`).set('Authorization', 'Bearer t');

it("records the donation for the accepted donor and updates their stats", async () => {
  SOSAlert.findOneAndUpdate.mockResolvedValue({ _id: sosId, acceptedDonor: donorId, hospital: 'SMS Hospital', requestType: 'sos' });
  const res = await complete();
  expect(res.status).toBe(200);

  // Only the patient's own, accepted (resolved) SOS, and it becomes completed.
  expect(SOSAlert.findOneAndUpdate.mock.calls[0][0]).toEqual(
    expect.objectContaining({ _id: sosId, patientId: 'p1', status: 'resolved', acceptedDonor: { $ne: null } }),
  );
  expect(SOSAlert.findOneAndUpdate.mock.calls[0][1].$set.status).toBe('completed');

  expect(Donation.create).toHaveBeenCalledWith(expect.objectContaining({
    donorId, hospitalName: 'SMS Hospital', status: 'Completed', recipientType: 'Emergency SOS',
  }));
  expect(DonorProfile.updateOne.mock.calls[0][1].$inc).toEqual({ totalDonations: 1, impactPoints: 100 });
  const userUpdate = User.updateOne.mock.calls[0][1];
  expect(userUpdate.$inc).toEqual({ donationsCount: 1 });
  expect(userUpdate.$set.avail).toBe('Available');
});

it('refuses an SOS that no donor has accepted', async () => {
  SOSAlert.findOneAndUpdate.mockResolvedValue(null);
  SOSAlert.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
  const res = await complete();
  expect(res.status).toBe(400);
  expect(Donation.create).not.toHaveBeenCalled();
});

it('a second confirmation (double tap) is OK but records nothing new', async () => {
  SOSAlert.findOneAndUpdate.mockResolvedValue(null);
  SOSAlert.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: sosId, status: 'completed' }) });
  const res = await complete();
  expect(res.status).toBe(200);
  expect(Donation.create).not.toHaveBeenCalled();
  expect(DonorProfile.updateOne).not.toHaveBeenCalled();
});
