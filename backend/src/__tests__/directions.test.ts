import request from 'supertest';
import express from 'express';

jest.mock('../models/User', () => ({ findById: jest.fn().mockResolvedValue({ _id: 'u1', role: 'patient' }) }));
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

const app = express();
app.use('/api', apiRoutes);
const fetchMock = jest.spyOn(global, 'fetch');
const get = (q: string) => request(app).get(`/api/directions?${q}`).set('Authorization', 'Bearer t');

afterEach(() => fetchMock.mockReset());

it('returns distance, time and a [lat, lng] path from the routing service', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({
    code: 'Ok',
    routes: [{ distance: 3215, duration: 250, geometry: { coordinates: [[75.7873, 26.9124], [75.8, 26.925]] } }],
  })));
  const res = await get('fromLat=26.9124&fromLng=75.7873&toLat=26.925&toLng=75.8');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ distanceKm: 3.2, durationMin: 4, path: [[26.9124, 75.7873], [26.925, 75.8]] });
  expect(String(fetchMock.mock.calls[0][0])).toContain('/route/v1/driving/75.7873,26.9124;75.8,26.925');
});

it('rejects bad coordinates without calling the routing service', async () => {
  const res = await get('fromLat=200&fromLng=75&toLat=26&toLng=75');
  expect(res.status).toBe(400);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('says so when there is no road route', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ code: 'NoRoute', routes: [] })));
  expect((await get('fromLat=0&fromLng=-30&toLat=1&toLng=-31')).status).toBe(404);
});

it('says so when the routing service is down', async () => {
  fetchMock.mockRejectedValue(new Error('timeout'));
  expect((await get('fromLat=26.9&fromLng=75.7&toLat=26.92&toLng=75.8')).status).toBe(502);
});
