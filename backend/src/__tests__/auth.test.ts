import request from 'supertest';
import express from 'express';
import apiRoutes from '../routes/api';

// Helper: wraps a resolved value so .exec() works on the mock
// .select() returns the same query, like Mongoose.
const withExec = (value: any): any => {
  const q: any = { exec: jest.fn().mockResolvedValue(value) };
  q.select = jest.fn().mockReturnValue(q);
  return q;
};

// Mock mongoose
jest.mock('mongoose', () => ({
  ...jest.requireActual('mongoose'),
  connect: jest.fn().mockResolvedValue(undefined),
  Types: { ObjectId: { isValid: jest.fn().mockReturnValue(true) } },
}));

// Mock User model — all query methods return objects with .exec()
jest.mock('../models/User', () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  updateOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) }),
  create: jest.fn(),
  find: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([]) }),
  countDocuments: jest.fn().mockResolvedValue(0),
  syncIndexes: jest.fn().mockResolvedValue(undefined),
  deleteMany: jest.fn().mockResolvedValue(undefined),
  insertMany: jest.fn().mockResolvedValue([]),
}));

jest.mock('../models/SOSAlert', () => ({
  findOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
  create: jest.fn(),
  find: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([]) }),
  countDocuments: jest.fn().mockResolvedValue(0),
}));

jest.mock('../models/Appointment', () => ({
  find: jest.fn().mockReturnValue({ lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([]) }) }),
  create: jest.fn(),
}));

jest.mock('../models/DonorProfile', () => ({
  deleteMany: jest.fn().mockResolvedValue(undefined),
  create: jest.fn(),
}));

jest.mock('../models/Donation', () => ({
  deleteMany: jest.fn().mockResolvedValue(undefined),
  insertMany: jest.fn().mockResolvedValue([]),
}));

jest.mock('../models/Achievement', () => ({
  deleteMany: jest.fn().mockResolvedValue(undefined),
  create: jest.fn(),
}));

jest.mock('../services/sessions', () => ({
  SESSION_TTL_MS: { web: 86400000, desktop: 2592000000, mobile: 2592000000 },
  createSession: jest.fn().mockResolvedValue({ _id: 'sid1' }),
  findActiveSession: jest.fn().mockResolvedValue({ _id: 'sid1', lastSeenAt: new Date() }),
  touchSession: jest.fn().mockResolvedValue(undefined),
  revokeSession: jest.fn().mockResolvedValue(true),
  revokeOtherSessions: jest.fn().mockResolvedValue(0),
  listActiveSessions: jest.fn().mockResolvedValue([]),
}));
jest.mock('../services/emailService', () => ({
  isEmailServiceConfigured: jest.fn().mockReturnValue(false),
  sendEmail: jest.fn().mockResolvedValue({ ok: false, skipped: true, reason: 'not configured' }),
}));

jest.mock('../services/notify', () => ({
  sendSMS: jest.fn().mockResolvedValue(undefined),
  sendWhatsApp: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed_password'),
  compare: jest.fn(),
}));

jest.mock('jsonwebtoken', () => ({
  sign: jest.fn().mockReturnValue('mock_token'),
  verify: jest.fn(),
}));

const app = express();
app.use(express.json());
app.use((req: any, _res: any, next: any) => {
  req.io = { to: () => ({ emit: jest.fn() }) };
  next();
});
app.use('/api', apiRoutes);

const UserMock = require('../models/User');
const bcryptMock = require('bcrypt');

describe('Auth Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Reset find to default empty
    UserMock.find.mockReturnValue({ exec: jest.fn().mockResolvedValue([]) });
  });

  describe('POST /api/auth/register', () => {
    it('should register a patient successfully', async () => {
      // findOne returns null (no existing user) — must include .exec()
      UserMock.findOne.mockReturnValue(withExec(null));
      UserMock.create.mockResolvedValue({
        _id: 'user123',
        name: 'Test Patient',
        email: 'patient@test.com',
        role: 'patient',
      });

      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Test Patient',
          email: 'patient@test.com',
          phone: '+1234567890',
          password: 'password123',
          role: 'patient',
        });

      expect(res.status).toBe(201);
      // Web session: JWT only in the httpOnly cookie, never in the body.
      expect(res.body).not.toHaveProperty('token');
      expect(res.headers['set-cookie']?.[0]).toMatch(/^token=mock_token;.*HttpOnly/);
      expect(res.body.user.role).toBe('patient');
    });

    it('should return the token in the body (and no cookie) for the mobile app', async () => {
      UserMock.findOne.mockReturnValue(withExec(null));
      UserMock.create.mockResolvedValue({
        _id: 'donor123',
        name: 'Test Donor',
        email: 'donor@test.com',
        role: 'donor',
      });

      const res = await request(app)
        .post('/api/auth/register')
        .set('X-Client-Type', 'mobile')
        .send({
          name: 'Test Donor',
          email: 'donor@test.com',
          password: 'password123',
          role: 'donor',
          bloodGroup: 'B+',
        });

      expect(res.status).toBe(201);
      expect(res.body.token).toBe('mock_token');
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(UserMock.create).toHaveBeenCalledWith(expect.objectContaining({ bloodGroup: 'B+' }));
    });

    it('should return 409 for duplicate email', async () => {
      // findOne returns an existing user
      UserMock.findOne.mockReturnValue(withExec({
        _id: 'existing123',
        email: 'existing@test.com',
      }));

      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Duplicate User',
          email: 'existing@test.com',
          password: 'password123',
          role: 'patient',
        });

      expect(res.status).toBe(409);
      expect(res.body).toHaveProperty('error');
    });

    it('should return 400 when admin role is requested', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Admin User',
          email: 'admin@test.com',
          password: 'password123',
          role: 'admin',
        });

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty('error');
    });
  });

  describe('POST /api/auth/login', () => {
    it('should login successfully with correct credentials', async () => {
      const mockUser = {
        _id: 'user123',
        name: 'Test User',
        email: 'user@test.com',
        role: 'patient',
        password: 'hashed_password',
      };
      UserMock.findOne.mockReturnValue(withExec(mockUser));
      bcryptMock.compare.mockResolvedValue(true);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'user@test.com', password: 'password123' });

      expect(res.status).toBe(200);
      expect(res.body).not.toHaveProperty('token');
      expect(res.headers['set-cookie']?.[0]).toMatch(/^token=mock_token;.*HttpOnly/);
      expect(res.body.user.email).toBe('user@test.com');
    });

    it('should issue a 30-day bearer token to the mobile app', async () => {
      const jwtMock = require('jsonwebtoken');
      UserMock.findOne.mockReturnValue(withExec({
        _id: 'donor123', name: 'Donor', email: 'donor@test.com', role: 'donor', password: 'hashed_password',
      }));
      bcryptMock.compare.mockResolvedValue(true);

      const res = await request(app)
        .post('/api/auth/login')
        .set('X-Client-Type', 'mobile')
        .send({ email: 'donor@test.com', password: 'password123' });

      expect(res.status).toBe(200);
      expect(res.body.token).toBe('mock_token');
      expect(res.headers['set-cookie']).toBeUndefined();
      const sessions = require('../services/sessions');
      expect(sessions.createSession).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'donor123', client: 'mobile', ttlMs: 30 * 24 * 60 * 60 * 1000 }),
      );
      expect(jwtMock.sign).toHaveBeenCalledWith(
        { sub: 'donor123', sid: 'sid1', typ: 'session' },
        expect.anything(),
        expect.objectContaining({ algorithm: 'HS256', issuer: 'thalai-connect', audience: 'thalai-api', expiresIn: 30 * 24 * 60 * 60 }),
      );
    });

    it('should return 401 for wrong password', async () => {
      const mockUser = {
        _id: 'user123',
        name: 'Test User',
        email: 'user@test.com',
        role: 'patient',
        password: 'hashed_password',
      };
      UserMock.findOne.mockReturnValue(withExec(mockUser));
      bcryptMock.compare.mockResolvedValue(false);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'user@test.com', password: 'wrongpassword' });

      expect(res.status).toBe(401);
      expect(res.body).toHaveProperty('error');
    });
  });
});

describe('Protected Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('GET /api/donors should return 401 without token', async () => {
    const res = await request(app).get('/api/donors');
    expect(res.status).toBe(401);
  });

  it('GET /api/donors/nearby should return 401 without token', async () => {
    const res = await request(app).get('/api/donors/nearby?lat=28.6&lng=77.2');
    expect(res.status).toBe(401);
  });

  it('GET /api/match should return 401 without token', async () => {
    const res = await request(app).get('/api/match?bloodGroup=B%2B&lat=28.6139&lng=77.2090');
    expect(res.status).toBe(401);
  });

  it('rejects a socket ticket used as a Bearer session token', async () => {
    const jwtMock = require('jsonwebtoken');
    jwtMock.verify.mockReturnValue({ sub: 'donor123', sid: 'sid1', typ: 'socket' });

    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer ticket');
    expect(res.status).toBe(401);
    expect(UserMock.findById).not.toHaveBeenCalled();
  });
});

describe('Mobile device + profile routes', () => {
  const donor = { _id: 'donor123', name: 'Donor', role: 'donor' };
  const patient = { _id: 'patient123', name: 'Patient', role: 'patient' };

  beforeEach(() => {
    jest.clearAllMocks();
    require('jsonwebtoken').verify.mockReturnValue({ sub: 'u1', sid: 'sid1', typ: 'session' });
    UserMock.updateMany = jest.fn().mockReturnValue(withExec({}));
    UserMock.findByIdAndUpdate = jest.fn().mockReturnValue(withExec({}));
  });

  it('POST /api/me/push-token rejects a non-Expo token', async () => {
    UserMock.findById.mockResolvedValue(donor);
    const res = await request(app)
      .post('/api/me/push-token')
      .set('Authorization', 'Bearer t')
      .send({ token: 'not-a-token', platform: 'android' });
    expect(res.status).toBe(400);
  });

  it('POST /api/me/push-token moves the device token to the signed-in user', async () => {
    UserMock.findById.mockResolvedValue(donor);
    const token = 'ExponentPushToken[abc123]';
    const res = await request(app)
      .post('/api/me/push-token')
      .set('Authorization', 'Bearer t')
      .send({ token, platform: 'android' });

    expect(res.status).toBe(200);
    // Removed from any previous owner first, then attached to this donor.
    expect(UserMock.updateMany).toHaveBeenCalledWith(
      { 'pushTokens.token': token },
      { $pull: { pushTokens: { token } } },
    );
    expect(UserMock.findByIdAndUpdate).toHaveBeenCalledWith('donor123', expect.objectContaining({
      $push: { pushTokens: expect.objectContaining({ $slice: -5 }) },
    }));
  });

  it('PATCH /api/me/profile lets a donor set blood group and availability', async () => {
    UserMock.findById.mockResolvedValue(donor);
    UserMock.findByIdAndUpdate.mockReturnValue({
      select: jest.fn().mockReturnValue(withExec({ ...donor, bloodGroup: 'O-', avail: 'Offline' })),
    });
    const res = await request(app)
      .patch('/api/me/profile')
      .set('Authorization', 'Bearer t')
      .send({ bloodGroup: 'O-', avail: 'Offline' });

    expect(res.status).toBe(200);
    expect(res.body.user.avail).toBe('Offline');
  });

  it('POST /api/patient/donation-request asks for location instead of crashing when the patient has none', async () => {
    // What Mongoose hands back for a patient who never shared a location.
    UserMock.findById.mockResolvedValue({ ...patient, bloodGroup: 'A+', location: { coordinates: [] } });
    const res = await request(app)
      .post('/api/patient/donation-request')
      .set('Authorization', 'Bearer t')
      .send({ donorId: '0123456789abcdef01234567' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/location/i);
  });

  it('PATCH /api/me/profile refuses availability for a patient', async () => {
    UserMock.findById.mockResolvedValue(patient);
    const res = await request(app)
      .patch('/api/me/profile')
      .set('Authorization', 'Bearer t')
      .send({ avail: 'Available' });
    expect(res.status).toBe(403);
  });
});

describe('Sessions, lockout and password change', () => {
  const UserMock = require('../models/User');
  const bcryptMock = require('bcrypt');
  const jwtMock = require('jsonwebtoken');
  const sessions = require('../services/sessions');
  const user = { _id: 'u1', name: 'Pat', email: 'pat@test.local', role: 'patient', password: 'hashed_password' };

  beforeEach(() => {
    jest.clearAllMocks();
    jwtMock.verify.mockReturnValue({ sub: 'u1', sid: 'sid1', typ: 'session' });
    sessions.findActiveSession.mockResolvedValue({ _id: 'sid1', lastSeenAt: new Date() });
    UserMock.findById.mockResolvedValue(user);
    UserMock.updateOne.mockReturnValue({ exec: jest.fn().mockResolvedValue({}) });
  });

  it('an unknown email still runs a bcrypt compare (no timing difference) and gets 401', async () => {
    UserMock.findOne.mockReturnValue(withExec(null));
    bcryptMock.compare.mockResolvedValue(false);
    const res = await request(app).post('/api/auth/login').send({ email: 'nobody@test.local', password: 'x' });
    expect(res.status).toBe(401);
    expect(bcryptMock.compare).toHaveBeenCalledTimes(1);
    expect(bcryptMock.compare.mock.calls[0][1]).toMatch(/^\$2b\$12\$/);
  });

  it('a wrong password counts the failure', async () => {
    UserMock.findOne.mockReturnValue(withExec({ ...user, failedLoginAttempts: 1 }));
    bcryptMock.compare.mockResolvedValue(false);
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: 'wrong' });
    expect(res.status).toBe(401);
    expect(UserMock.updateOne).toHaveBeenCalledWith({ _id: 'u1' }, { $set: { failedLoginAttempts: 2, lockUntil: null } });
  });

  it('the 5th wrong password locks the account for 15 minutes (429)', async () => {
    UserMock.findOne.mockReturnValue(withExec({ ...user, failedLoginAttempts: 4 }));
    bcryptMock.compare.mockResolvedValue(false);
    const before = Date.now();
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: 'wrong' });
    expect(res.status).toBe(429);
    const update = UserMock.updateOne.mock.calls[0][1].$set;
    expect(update.failedLoginAttempts).toBe(0);
    expect(update.lockUntil.getTime() - before).toBeGreaterThanOrEqual(15 * 60 * 1000 - 1000);
  });

  it('a locked account is refused even with the right password, without checking it', async () => {
    UserMock.findOne.mockReturnValue(withExec({ ...user, lockUntil: new Date(Date.now() + 60_000) }));
    bcryptMock.compare.mockResolvedValue(true);
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: 'right' });
    expect(res.status).toBe(429);
    expect(bcryptMock.compare).not.toHaveBeenCalled();
    expect(sessions.createSession).not.toHaveBeenCalled();
  });

  it('a successful login after failures resets the counter', async () => {
    UserMock.findOne.mockReturnValue(withExec({ ...user, failedLoginAttempts: 3 }));
    bcryptMock.compare.mockResolvedValue(true);
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: 'right' });
    expect(res.status).toBe(200);
    expect(UserMock.updateOne).toHaveBeenCalledWith({ _id: 'u1' }, { $set: { failedLoginAttempts: 0, lockUntil: null } });
  });

  it('a revoked or expired session is refused (401)', async () => {
    sessions.findActiveSession.mockResolvedValue(null);
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer t');
    expect(res.status).toBe(401);
  });

  it('an ended session also deletes the cookie, so the browser stops sending it', async () => {
    sessions.findActiveSession.mockResolvedValue(null);
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer dead');
    expect(res.status).toBe(401);
    expect(res.headers['set-cookie']?.[0]).toMatch(/^token=;.*Expires=Thu, 01 Jan 1970/);
  });

  it('an old token without a session id is refused (401)', async () => {
    jwtMock.verify.mockReturnValue({ id: 'u1', role: 'patient' });
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer t');
    expect(res.status).toBe(401);
    expect(sessions.findActiveSession).not.toHaveBeenCalled();
  });

  it('tokens are verified with the algorithm, issuer and audience pinned', async () => {
    await request(app).get('/api/auth/me').set('Authorization', 'Bearer t');
    expect(jwtMock.verify).toHaveBeenCalledWith('t', expect.anything(), {
      algorithms: ['HS256'], issuer: 'thalai-connect', audience: 'thalai-api',
    });
  });

  it('logout revokes the session on the server', async () => {
    const res = await request(app).post('/api/auth/logout').set('Authorization', 'Bearer t');
    expect(res.status).toBe(200);
    expect(sessions.revokeSession).toHaveBeenCalledWith('sid1', 'u1');
  });

  it('logout without a token still succeeds', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(sessions.revokeSession).not.toHaveBeenCalled();
  });

  it('change password needs the right current password', async () => {
    UserMock.findById.mockImplementation(() => {
      const q: any = Promise.resolve(user);
      q.select = jest.fn().mockReturnValue(withExec(user));
      return q;
    });
    bcryptMock.compare.mockResolvedValue(false);
    const res = await request(app).post('/api/auth/password').set('Authorization', 'Bearer t')
      .send({ currentPassword: 'wrong', newPassword: 'newpass123' });
    expect(res.status).toBe(400);
    expect(sessions.revokeOtherSessions).not.toHaveBeenCalled();
  });

  it('change password rejects a weak new password', async () => {
    const res = await request(app).post('/api/auth/password').set('Authorization', 'Bearer t')
      .send({ currentPassword: 'oldpass123', newPassword: 'password' });
    expect(res.status).toBe(400);
  });

  it('change password saves the new hash and signs out every other session', async () => {
    UserMock.findById.mockImplementation(() => {
      const q: any = Promise.resolve(user);
      q.select = jest.fn().mockReturnValue(withExec(user));
      return q;
    });
    bcryptMock.compare.mockResolvedValue(true);
    sessions.revokeOtherSessions.mockResolvedValue(2);
    const res = await request(app).post('/api/auth/password').set('Authorization', 'Bearer t')
      .send({ currentPassword: 'oldpass123', newPassword: 'newpass123' });
    expect(res.status).toBe(200);
    expect(res.body.otherSessionsSignedOut).toBe(2);
    expect(sessions.revokeOtherSessions).toHaveBeenCalledWith('u1', 'sid1');
    expect(UserMock.updateOne.mock.calls[0][1].$set.password).toBe('hashed_password');
  });

  it('lists your sessions and marks the current one', async () => {
    sessions.listActiveSessions.mockResolvedValue([
      { _id: 'sid1', client: 'web', createdAt: new Date(), lastSeenAt: new Date(), expiresAt: new Date() },
      { _id: 'sid2', client: 'mobile', createdAt: new Date(), lastSeenAt: new Date(), expiresAt: new Date() },
    ]);
    const res = await request(app).get('/api/auth/sessions').set('Authorization', 'Bearer t');
    expect(res.status).toBe(200);
    expect(res.body.sessions.map((s: any) => [s.id, s.current])).toEqual([['sid1', true], ['sid2', false]]);
  });

  it("revoking someone else's session gives 404 (scoped to your user)", async () => {
    sessions.revokeSession.mockResolvedValue(false);
    const res = await request(app).delete('/api/auth/sessions/other').set('Authorization', 'Bearer t');
    expect(res.status).toBe(404);
    expect(sessions.revokeSession).toHaveBeenCalledWith('other', 'u1');
  });

  it('the socket ticket is bound to the current session', async () => {
    jwtMock.sign.mockReturnValue('ticket');
    const res = await request(app).get('/api/auth/socket-ticket').set('Authorization', 'Bearer t');
    expect(res.status).toBe(200);
    expect(jwtMock.sign).toHaveBeenCalledWith(
      { sub: 'u1', sid: 'sid1', typ: 'socket' },
      expect.anything(),
      expect.objectContaining({ audience: 'thalai-socket', expiresIn: 60 }),
    );
  });

  it('verifySocketTicket refuses a ticket whose session has ended', async () => {
    const { verifySocketTicket } = require('../middleware/auth');
    jwtMock.verify.mockReturnValue({ sub: 'u1', sid: 'sid1', typ: 'socket' });
    sessions.findActiveSession.mockResolvedValue(null);
    expect(await verifySocketTicket('x')).toBeNull();
    sessions.findActiveSession.mockResolvedValue({ _id: 'sid1' });
    expect(await verifySocketTicket('x')).toEqual({ id: 'u1' });
  });

  it('verifySocketTicket refuses a session token used as a ticket', async () => {
    const { verifySocketTicket } = require('../middleware/auth');
    jwtMock.verify.mockReturnValue({ sub: 'u1', sid: 'sid1', typ: 'session' });
    expect(await verifySocketTicket('x')).toBeNull();
  });
});
