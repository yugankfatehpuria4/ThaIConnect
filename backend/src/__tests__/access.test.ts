import request from 'supertest';
import express from 'express';
import apiRoutes from '../routes/api';
import { authMiddleware } from '../middleware/auth';
import donorRoutes from '../routes/donorStats';

// Access control and input checks, tested against the real routers.
// Models are mocked: these tests only care about who gets through and what
// input is accepted, never about database results.

// .select() returns the same query, like Mongoose.
const withExec = (value: any): any => {
  const q: any = { exec: jest.fn().mockResolvedValue(value) };
  q.select = jest.fn().mockReturnValue(q);
  return q;
};

jest.mock('mongoose', () => ({
  ...jest.requireActual('mongoose'),
  connect: jest.fn().mockResolvedValue(undefined),
  Types: { ObjectId: { isValid: jest.fn().mockReturnValue(true) } },
}));
jest.mock('../models/User', () => ({ findById: jest.fn(), findOne: jest.fn(), findByIdAndUpdate: jest.fn(), find: jest.fn(), updateOne: jest.fn() }));
jest.mock('../models/SOSAlert', () => ({ findOne: jest.fn(), find: jest.fn() }));
jest.mock('../models/Appointment', () => ({}));
jest.mock('../models/DonorProfile', () => ({}));
jest.mock('../models/Donation', () => ({}));
jest.mock('../models/Achievement', () => ({}));
jest.mock('../services/sessions', () => ({
  SESSION_TTL_MS: { web: 86400000, desktop: 2592000000, mobile: 2592000000 },
  createSession: jest.fn().mockResolvedValue({ _id: 'sid1' }),
  findActiveSession: jest.fn().mockResolvedValue({ _id: 'sid1', lastSeenAt: new Date() }),
  touchSession: jest.fn().mockResolvedValue(undefined),
  revokeSession: jest.fn().mockResolvedValue(true),
  revokeOtherSessions: jest.fn().mockResolvedValue(0),
  listActiveSessions: jest.fn().mockResolvedValue([]),
}));
jest.mock('../services/emailService', () => ({ isEmailServiceConfigured: () => false, sendEmail: jest.fn() }));
jest.mock('../services/notify', () => ({ sendSMS: jest.fn(), sendWhatsApp: jest.fn() }));
jest.mock('jsonwebtoken', () => ({ sign: jest.fn(), verify: jest.fn().mockReturnValue({ sub: 'u1', sid: 'sid1', typ: 'session' }) }));

const UserMock = require('../models/User');

const app = express();
app.use(express.json());
app.use((req: any, _res, next) => { req.io = { to: () => ({ emit: jest.fn() }) }; next(); });
app.use('/api', apiRoutes);
app.use('/api/donor', donorRoutes);

type Role = 'patient' | 'donor' | 'admin';
const ALL_ROLES: Role[] = ['patient', 'donor', 'admin'];

// Every route, the roles allowed to call it, read straight from the routers.
function routeInventory() {
  const routes: { key: string; method: string; path: string; hasAuth: boolean; roles: Role[] | null }[] = [];
  const mounts: [any, string][] = [[apiRoutes, '/api'], [donorRoutes, '/api/donor']];
  // The /api router is made of one router per feature, so walk into those too.
  const routeLayers = (router: any): any[] =>
    router.stack.flatMap((layer: any) => (layer.route ? [layer] : layer.handle?.stack ? routeLayers(layer.handle) : []));
  for (const [router, prefix] of mounts) {
    for (const layer of routeLayers(router)) {
      const handlers = layer.route.stack.map((l: any) => l.handle);
      const guard = handlers.find((h: any) => Array.isArray(h.roles));
      for (const method of Object.keys(layer.route.methods)) {
        const path = prefix + layer.route.path;
        routes.push({
          key: `${method.toUpperCase()} ${path}`,
          method,
          path,
          hasAuth: handlers.includes(authMiddleware),
          roles: guard ? [...guard.roles].sort() : null,
        });
      }
    }
  }
  return routes;
}

const PUBLIC_ROUTES = [
  'POST /api/auth/register',
  'POST /api/auth/login',
  'POST /api/auth/logout',
  'POST /api/sos/public',
  'GET /api/location/approx',
];

// The access policy, written out in full. Changing who can call a route means
// changing this list on purpose.
const EXPECTED_ROLES: Record<string, string> = {
  'GET /api/auth/me': 'admin,donor,patient',
  'GET /api/auth/socket-ticket': 'admin,donor,patient',
  'POST /api/auth/password': 'admin,donor,patient',
  'GET /api/auth/sessions': 'admin,donor,patient',
  'DELETE /api/auth/sessions/:sid': 'admin,donor,patient',
  'POST /api/me/location': 'admin,donor,patient',
  'POST /api/me/push-token': 'donor,patient',
  'DELETE /api/me/push-token': 'donor,patient',
  'PATCH /api/me/profile': 'donor,patient',
  'GET /api/donors': 'admin,patient',
  'GET /api/users': 'admin',
  'PUT /api/users/:id': 'admin',
  'DELETE /api/users/:id': 'admin',
  'GET /api/admin/stats': 'admin',
  'POST /api/seed': 'admin',
  'POST /api/sos': 'patient',
  'POST /api/sos/respond': 'donor',
  'POST /api/sos/:id/complete': 'patient',
  'GET /api/sos': 'admin,patient',
  'GET /api/donors/:id/profile': 'admin,patient',
  'GET /api/donors/nearby': 'admin,patient',
  'GET /api/match': 'admin,patient',
  'POST /api/match': 'admin,patient',
  'POST /api/patient/donation-request': 'patient',
  'GET /api/patient/timeline': 'patient',
  'POST /api/patient/timeline': 'patient',
  'GET /api/patient/appointments': 'patient',
  'POST /api/patient/appointments': 'patient',
  'POST /api/patient/predictions/model': 'patient',
  'POST /api/patient/predictions/build-dataset': 'admin',
  'POST /api/ai/chat': 'admin,donor,patient',
  'GET /api/directions': 'admin,donor,patient',
  'GET /api/admin/sos-delivery-logs': 'admin',
  'GET /api/donor/dashboard': 'donor',
  'GET /api/donor/history': 'donor',
  'GET /api/donor/export-pdf': 'donor',
  'GET /api/donor/export-csv': 'donor',
  'GET /api/donor/achievements': 'donor',
  'GET /api/donor/sos-alerts': 'donor',
  'GET /api/donor/leaderboard': 'admin,donor',
};

function signInAs(role: Role, extra: Record<string, unknown> = {}) {
  UserMock.findById.mockResolvedValue({ _id: 'u1', name: 'Test', role, ...extra });
}

const sampleId = '0123456789abcdef01234567';

describe('route inventory', () => {
  const routes = routeInventory();

  it('every non-public route requires sign-in and declares its roles', () => {
    const problems = routes
      .filter((r) => !PUBLIC_ROUTES.includes(r.key))
      .filter((r) => !r.hasAuth || !r.roles)
      .map((r) => `${r.key} (auth: ${r.hasAuth}, roles: ${r.roles})`);
    expect(problems).toEqual([]);
  });

  it('roles match the written access policy exactly', () => {
    const actual = Object.fromEntries(
      routes.filter((r) => !PUBLIC_ROUTES.includes(r.key)).map((r) => [r.key, r.roles!.join(',')]),
    );
    expect(actual).toEqual(EXPECTED_ROLES);
  });
});

describe('wrong role gets 403', () => {
  const cases = routeInventory()
    .filter((r) => r.roles)
    .flatMap((r) => ALL_ROLES.filter((role) => !r.roles!.includes(role)).map((role) => [r.key, role, r] as const));

  it.each(cases)('%s as %s → 403', async (_key, role, route) => {
    signInAs(role);
    const url = route.path.replace(':id', sampleId);
    const res = await (request(app) as any)[route.method](url).set('Authorization', 'Bearer t').send({});
    expect(res.status).toBe(403);
  });

  it('no token at all → 401', async () => {
    const res = await request(app).get('/api/users');
    expect(res.status).toBe(401);
  });
});

describe('admin endpoints reject non-admins', () => {
  const adminRoutes = routeInventory().filter((r) => r.roles?.join(',') === 'admin');

  it.each(adminRoutes.flatMap((r) => (['patient', 'donor'] as Role[]).map((role) => [r.key, role, r] as const)))(
    '%s as %s → 403',
    async (_key, role, route) => {
      signInAs(role);
      const res = await (request(app) as any)[route.method](route.path.replace(':id', sampleId)).set('Authorization', 'Bearer t').send({});
      expect(res.status).toBe(403);
    },
  );
});

describe('input validation', () => {
  beforeEach(() => jest.clearAllMocks());

  it('SOS with an invalid blood group → 400', async () => {
    signInAs('patient');
    const res = await request(app).post('/api/sos').set('Authorization', 'Bearer t').send({ bloodGroup: 'Z+' });
    expect(res.status).toBe(400);
  });

  it('SOS hospital name that is far too long → 400', async () => {
    signInAs('patient');
    const res = await request(app).post('/api/sos').set('Authorization', 'Bearer t').send({ hospital: 'x'.repeat(500) });
    expect(res.status).toBe(400);
  });

  it('AI chat with an empty message → 400', async () => {
    signInAs('patient');
    const res = await request(app).post('/api/ai/chat').set('Authorization', 'Bearer t').send({ message: '   ' });
    expect(res.status).toBe(400);
  });

  it('AI chat with an over-long message → 400', async () => {
    signInAs('patient');
    const res = await request(app).post('/api/ai/chat').set('Authorization', 'Bearer t').send({ message: 'a'.repeat(2001) });
    expect(res.status).toBe(400);
  });

  it('prediction with an impossible hemoglobin value → 400 naming the field', async () => {
    signInAs('patient');
    const res = await request(app)
      .post('/api/patient/predictions/model')
      .set('Authorization', 'Bearer t')
      .send({ age: 22, gender: 'Female', hemoglobin: 99 });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/hemoglobin/);
  });

  it('removing a push token without a token → 400', async () => {
    signInAs('donor');
    const res = await request(app).delete('/api/me/push-token').set('Authorization', 'Bearer t').send({});
    expect(res.status).toBe(400);
  });

  it('admin update with a bad role value → 400', async () => {
    signInAs('admin');
    const res = await request(app).put(`/api/users/${sampleId}`).set('Authorization', 'Bearer t').send({ role: 'superuser' });
    expect(res.status).toBe(400);
  });

  it('admin update with no allowed fields → 400', async () => {
    signInAs('admin');
    const res = await request(app).put(`/api/users/${sampleId}`).set('Authorization', 'Bearer t').send({ password: 'hack' });
    expect(res.status).toBe(400);
  });

  it('admin cannot remove their own admin role', async () => {
    signInAs('admin', { _id: sampleId });
    const res = await request(app).put(`/api/users/${sampleId}`).set('Authorization', 'Bearer t').send({ role: 'patient' });
    expect(res.status).toBe(400);
  });

  it('admin cannot delete their own account', async () => {
    signInAs('admin', { _id: sampleId });
    const res = await request(app).delete(`/api/users/${sampleId}`).set('Authorization', 'Bearer t');
    expect(res.status).toBe(400);
  });

  it('admin cannot give a user an email another account already has → 409', async () => {
    signInAs('admin');
    UserMock.findOne.mockReturnValue(withExec({ _id: 'someone-else' }));
    const res = await request(app).put(`/api/users/${sampleId}`).set('Authorization', 'Bearer t').send({ email: 'taken@test.local' });
    expect(res.status).toBe(409);
  });
});
