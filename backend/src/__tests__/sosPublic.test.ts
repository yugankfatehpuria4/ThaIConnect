import request from 'supertest';
import express from 'express';

// The public SOS page needs no login, so anyone can type any phone number.
// It may sign the caller in only to a guest account it created itself, never
// to a registered patient who happens to own that number.

jest.mock('mongoose', () => ({
  ...jest.requireActual('mongoose'),
  connect: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../models/User', () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn().mockResolvedValue(undefined),
  create: jest.fn(),
  find: jest.fn(),
}));
jest.mock('../models/SOSAlert', () => ({ findOne: jest.fn(), create: jest.fn() }));
jest.mock('../models/Appointment', () => ({}));
jest.mock('../services/sessions', () => ({
  SESSION_TTL_MS: { web: 86400000, desktop: 2592000000, mobile: 2592000000 },
  createSession: jest.fn().mockResolvedValue({ _id: 'sid1' }),
  findActiveSession: jest.fn(),
  touchSession: jest.fn().mockResolvedValue(undefined),
  revokeSession: jest.fn(),
  revokeOtherSessions: jest.fn(),
  listActiveSessions: jest.fn(),
}));
jest.mock('../services/notify', () => ({
  sendPhoneMessage: jest.fn().mockResolvedValue({ channel: 'sms', status: 'skipped' }),
}));
jest.mock('../services/push', () => ({ sendPushToUsers: jest.fn().mockResolvedValue([]) }));
jest.mock('../services/emailService', () => ({
  isEmailServiceConfigured: () => false,
  sendEmail: jest.fn().mockResolvedValue({ ok: false, skipped: true, reason: 'not configured' }),
}));
jest.mock('jsonwebtoken', () => ({ sign: jest.fn().mockReturnValue('guest_token'), verify: jest.fn() }));

import apiRoutes from '../routes/api';
import { sosLimiter } from '../middleware/rateLimits';

const UserMock = require('../models/User');
const SOSMock = require('../models/SOSAlert');
const sessions = require('../services/sessions');

const app = express();
app.use(express.json());
app.use((req: any, _res, next) => { req.io = { to: () => ({ emit: jest.fn() }) }; next(); });
app.use('/api', apiRoutes);

const body = {
  patientName: 'Caller Name',
  phone: '9876543210',
  bloodGroup: 'B+',
  hospital: 'City Hospital',
  lat: 26.9,
  lng: 75.8,
};

beforeEach(() => {
  jest.clearAllMocks();
  // Each test sends an SOS; don't let the 5-per-5-minutes limit carry over.
  for (const ip of ['::ffff:127.0.0.1', '127.0.0.1', '::1']) sosLimiter.resetKey(ip);
  SOSMock.findOne.mockReturnValue({ sort: jest.fn().mockResolvedValue(null) });
  SOSMock.create.mockImplementation(async (doc: any) => ({
    _id: 'sos1',
    ...doc,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    deliveryLogs: [],
    save: jest.fn(),
  }));
  UserMock.find.mockReturnValue({ limit: () => ({ exec: jest.fn().mockResolvedValue([]) }) });
});

it('a registered patient\'s phone number does not sign the caller in or change their profile', async () => {
  UserMock.findOne.mockResolvedValue({ _id: 'real1', email: 'real.patient@gmail.com', role: 'patient', name: 'Real' });
  const res = await request(app).post('/api/sos/public').send(body);
  expect(res.status).toBe(201);
  expect(res.headers['set-cookie']).toBeUndefined();
  expect(sessions.createSession).not.toHaveBeenCalled();
  expect(UserMock.findByIdAndUpdate).not.toHaveBeenCalled();
});

it('a returning guest gets a 12-hour web session to follow the SOS', async () => {
  UserMock.findOne.mockResolvedValue({ _id: 'g1', email: 'sos_1_2@emergency.thalai', role: 'patient', name: 'Guest' });
  const res = await request(app).post('/api/sos/public').send(body);
  expect(res.status).toBe(201);
  expect(sessions.createSession).toHaveBeenCalledWith(
    expect.objectContaining({ userId: 'g1', client: 'web', ttlMs: 12 * 60 * 60 * 1000 }),
  );
  expect(res.headers['set-cookie']?.[0]).toMatch(/^token=guest_token;.*HttpOnly/);
  expect(UserMock.findByIdAndUpdate).toHaveBeenCalled();
});

it('a new phone number creates a guest account and signs it in', async () => {
  UserMock.findOne.mockResolvedValue(null);
  UserMock.create.mockImplementation(async (doc: any) => ({ _id: 'g2', ...doc }));
  const res = await request(app).post('/api/sos/public').send(body);
  expect(res.status).toBe(201);
  expect(UserMock.create.mock.calls[0][0].email).toMatch(/@emergency\.thalai$/);
  expect(sessions.createSession).toHaveBeenCalledWith(expect.objectContaining({ userId: 'g2' }));
});

it('alerts compatible donors only, widening to 50 km when nobody is within 15 km, best-ranked first', async () => {
  const at = (lng: number, lat: number) => ({ type: 'Point', coordinates: [lng, lat] });
  const far = { _id: 'far', bloodGroup: 'O-', avail: 'Available', location: at(75.8, 27.2), phone: '1' }; // ~33 km
  const near = { _id: 'near', bloodGroup: 'B+', avail: 'Available', location: at(75.8, 26.95), phone: '2' }; // ~5 km
  const wrongGroup = { _id: 'wrong', bloodGroup: 'A+', avail: 'Available', location: at(75.8, 26.9), phone: '3' }; // A+ can't give to B+
  const searches: number[] = [];
  UserMock.find.mockImplementation((q: any) => {
    const meters = q.location.$near.$maxDistance;
    searches.push(meters);
    return { limit: () => ({ exec: jest.fn().mockResolvedValue(meters === 15000 ? [] : [far, wrongGroup, near]) }) };
  });
  UserMock.findOne.mockResolvedValue(null);
  UserMock.create.mockImplementation(async (doc: any) => ({ _id: 'g3', ...doc }));
  const emitted: string[] = [];
  const appWithIo = express();
  appWithIo.use(express.json());
  appWithIo.use((req: any, _res, next) => { req.io = { to: (room: string) => ({ emit: () => emitted.push(room) }) }; next(); });
  appWithIo.use('/api', apiRoutes);

  const res = await request(appWithIo).post('/api/sos/public').send(body);
  expect(res.status).toBe(201);
  expect(searches).toEqual([15000, 50000]);
  expect(emitted).toEqual(['near', 'far']);
  expect(res.body.donorsNotified).toBe(2);
});

it("a signed-in patient's first SOS works when the location only comes with the request", async () => {
  require('jsonwebtoken').verify.mockReturnValue({ sub: 'p1', sid: 'sid1', typ: 'session' });
  sessions.findActiveSession.mockResolvedValue({ _id: 'sid1', lastSeenAt: new Date() });
  UserMock.findById.mockResolvedValue({ _id: 'p1', role: 'patient', name: 'Pat', bloodGroup: 'B+', location: {} });
  const res = await request(app)
    .post('/api/sos')
    .set('Authorization', 'Bearer t')
    .send({ bloodGroup: 'B+', lat: 26.9, lng: 75.8 });
  expect(res.status).toBe(201);
  expect(SOSMock.create.mock.calls[0][0].location).toEqual({ type: 'Point', coordinates: [75.8, 26.9] });
});

it('the public SOS also pushes to matched donors (app closed) and logs every attempt', async () => {
  const push = require('../services/push');
  push.sendPushToUsers.mockResolvedValue([{ userId: '0123456789abcdef01234567', status: 'sent' }]);
  const at = { type: 'Point', coordinates: [75.8, 26.91] };
  const donor = { _id: '0123456789abcdef01234567', name: 'D', bloodGroup: 'O-', avail: 'Available', location: at, phone: '9876500000' };
  UserMock.find.mockReturnValue({ limit: () => ({ exec: jest.fn().mockResolvedValue([donor]) }) });
  UserMock.findOne.mockResolvedValue(null);
  UserMock.create.mockImplementation(async (doc: any) => ({ _id: 'g4', ...doc }));

  const res = await request(app).post('/api/sos/public').send(body);
  expect(res.status).toBe(201);
  expect(push.sendPushToUsers).toHaveBeenCalledWith(
    ['0123456789abcdef01234567'],
    expect.objectContaining({ data: expect.objectContaining({ type: 'sos', sosId: 'sos1' }) }),
  );
  const alert = await SOSMock.create.mock.results[0].value;
  expect(alert.deliveryLogs.map((l: any) => `${l.channel}:${l.event}`).sort()).toEqual([
    'email:sos-created',
    'push:sos-created',
    'sms:sos-created',
    'sms:sos-sent-confirmation',
    'socket:sos-created',
  ]);
  expect(alert.save).toHaveBeenCalled();
});
