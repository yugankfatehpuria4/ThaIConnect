import request from 'supertest';
import express from 'express';

// A patient only sees donors who can give to them.

jest.mock('../models/User', () => ({ findById: jest.fn(), find: jest.fn() }));
jest.mock('../models/SOSAlert', () => ({}));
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
jest.mock('jsonwebtoken', () => ({ sign: jest.fn(), verify: jest.fn().mockReturnValue({ sub: 'u1', sid: 'sid1', typ: 'session' }) }));

import apiRoutes from '../routes/api';

const UserMock = require('../models/User');
const app = express();
app.use(express.json());
app.use('/api', apiRoutes);

const at = { type: 'Point', coordinates: [75.79, 26.91] };
const donors = [
  { _id: 'o-neg', name: 'O neg', bloodGroup: 'O-', avail: 'Available', location: at },
  { _id: 'b-pos', name: 'B pos', bloodGroup: 'B+', avail: 'Available', location: at },
  { _id: 'none', name: 'No group', avail: 'Available', location: at },
];

beforeEach(() => {
  UserMock.find.mockReturnValue({ limit: () => ({ exec: jest.fn().mockResolvedValue(donors) }) });
});

const ids = (res: request.Response) => res.body.map((d: { _id: string }) => d._id).sort();

it("a patient sees only donors compatible with their own blood group", async () => {
  UserMock.findById.mockResolvedValue({ _id: 'u1', role: 'patient', bloodGroup: 'A+' });
  const res = await request(app).get('/api/donors/nearby?lat=26.91&lng=75.79').set('Authorization', 'Bearer t');
  expect(res.status).toBe(200);
  expect(ids(res)).toEqual(['o-neg']); // B+ can't give to A+; no blood group is never a match
});

it('an admin sees every donor', async () => {
  UserMock.findById.mockResolvedValue({ _id: 'u1', role: 'admin' });
  const res = await request(app).get('/api/donors/nearby?lat=26.91&lng=75.79').set('Authorization', 'Bearer t');
  expect(ids(res)).toEqual(['b-pos', 'none', 'o-neg']);
});
