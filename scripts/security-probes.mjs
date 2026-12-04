// Security probes against the running backend (:5002). Each line is one
// attempt to get around access control; every one of them should be refused.
// Creates throwaway accounts and deletes them at the end.
//
//   node scripts/security-probes.mjs

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fromBackend = createRequire(path.join(repo, 'backend/package.json'));
const mongoose = fromBackend('mongoose');
const jwt = fromBackend('jsonwebtoken');
const { io } = createRequire(path.join(repo, 'frontend/package.json'))('socket.io-client');
fromBackend('dotenv').config({ path: path.join(repo, 'backend/.env'), quiet: true });

const API = 'http://127.0.0.1:5002/api';
const tag = `probe${Date.now()}`;
let failures = 0;

async function call(pathname, { method = 'GET', body, token, headers = {} } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Client-Type': 'mobile', ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const full = await res.text();
  return { status: res.status, body: full.slice(0, 90), full };
}

function expectStatus(label, expected, result) {
  const ok = result.status === expected;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(result.status).padEnd(3)} (want ${expected})  ${label}`);
}

async function signUp(role, bloodGroup, name = role) {
  const res = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-Type': 'mobile' },
    body: JSON.stringify({ name: `Probe ${role}`, email: `${tag}.${name}@test.local`, password: 'password123', role, bloodGroup }),
  });
  return (await res.json()).token;
}

async function logIn(name, password = 'password123') {
  const res = await call('/auth/login', { method: 'POST', body: { email: `${tag}.${name}@test.local`, password } });
  return { status: res.status, token: res.status === 200 ? JSON.parse(res.full).token : undefined };
}

function expectTrue(label, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
}

// Resolves 'connected' or the server's refusal message.
function trySocket(handshake) {
  return new Promise((resolve) => {
    const socket = io('http://127.0.0.1:5002', { transports: ['websocket'], reconnection: false, ...handshake });
    const done = (result) => { socket.close(); resolve(result); };
    socket.on('connect', () => done('connected'));
    socket.on('connect_error', (err) => done(err.message));
    setTimeout(() => done('timeout'), 5000);
  });
}

try {
  const patient = await signUp('patient', 'A+');
  const donor = await signUp('donor', 'B+'); // B+ cannot give to an A+ patient

  // Wrong role on admin endpoints
  expectStatus('patient → GET /users', 403, await call('/users', { token: patient }));
  expectStatus('patient → GET /admin/stats', 403, await call('/admin/stats', { token: patient }));
  expectStatus('donor → GET /admin/sos-delivery-logs', 403, await call('/admin/sos-delivery-logs', { token: donor }));
  expectStatus('donor → DELETE /users/:id', 403, await call('/users/0123456789abcdef01234567', { method: 'DELETE', token: donor }));

  // Wrong role on other role-only endpoints (these were open before M1)
  expectStatus('patient → GET /donor/dashboard', 403, await call('/donor/dashboard', { token: patient }));
  expectStatus('patient → GET /donor/history', 403, await call('/donor/history', { token: patient }));
  expectStatus('patient → GET /donor/export-csv', 403, await call('/donor/export-csv', { token: patient }));
  expectStatus('donor → POST /sos', 403, await call('/sos', { method: 'POST', token: donor, body: {} }));
  expectStatus('patient → POST /sos/respond', 403, await call('/sos/respond', { method: 'POST', token: patient, body: { sosId: '0123456789abcdef01234567', response: 'accepted' } }));
  expectStatus('donor → GET /donors/nearby', 403, await call('/donors/nearby?lat=26.9&lng=75.8', { token: donor }));

  // Tampered role claims from the client are ignored; the server's role wins
  expectStatus('donor claims admin in a header → GET /users', 403, await call('/users', { token: donor, headers: { 'X-Role': 'admin' } }));
  expectStatus('donor claims admin in the query → GET /users?role=admin', 403, await call('/users?role=admin', { token: donor }));
  expectStatus('patient tries to make itself admin via PATCH /me/profile', 400, await call('/me/profile', { method: 'PATCH', token: patient, body: { role: 'admin' } }));
  expectStatus('sign up as admin', 400, await call('/auth/register', { method: 'POST', body: { name: 'Probe Admin', email: `${tag}.admin@test.local`, password: 'password123', role: 'admin' } }));

  // Bad or missing credentials
  expectStatus('forged token (bad signature) → GET /auth/me', 401, await call('/auth/me', { token: 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6IngiLCJyb2xlIjoiYWRtaW4ifQ.bad' }));
  expectStatus('no token → GET /users', 401, await call('/users'));

  // Blood compatibility is decided on the server
  await call('/me/location', { method: 'POST', token: patient, body: { lat: 26.9124, lng: 75.7873 } });
  const donorId = (await (await fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${donor}` } })).json()).user.id;
  expectStatus('patient requests an incompatible donor (B+ → A+)', 400, await call('/patient/donation-request', { method: 'POST', token: patient, body: { donorId } }));

  // ── Sessions (M2) ──────────────────────────────────────────────────────────
  // A token from before sessions existed (no session id) no longer works.
  const legacy = jwt.sign({ id: donorId, role: 'donor' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  expectStatus('old-style token without a session id → GET /auth/me', 401, await call('/auth/me', { token: legacy }));

  // Two more devices for the patient: B and C.
  const deviceB = (await logIn('patient')).token;
  const deviceC = (await logIn('patient')).token;
  const listed = JSON.parse((await call('/auth/sessions', { token: deviceB })).full).sessions;
  expectTrue('GET /auth/sessions lists all 3 devices, current one marked', listed.length === 3 && listed.filter((x) => x.current).length === 1, `${listed.length} sessions`);
  // Someone else can't sign out your devices.
  const revokeByOther = [];
  for (const { id } of listed) revokeByOther.push((await call(`/auth/sessions/${id}`, { method: 'DELETE', token: donor })).status);
  expectTrue("donor can't sign out any of the patient's sessions", revokeByOther.every((x) => x === 404), revokeByOther.join(','));

  // Logout really ends the session: a copied token stops working.
  const ticketBeforeLogout = JSON.parse((await call('/auth/socket-ticket', { token: patient })).full).ticket;
  expectStatus('logout (device A)', 200, await call('/auth/logout', { method: 'POST', token: patient }));
  expectStatus('copied token after logout → GET /auth/me', 401, await call('/auth/me', { token: patient }));
  expectStatus('other device still signed in → GET /auth/me', 200, await call('/auth/me', { token: deviceB }));
  expectTrue('socket ticket from a logged-out session is refused', (await trySocket({ auth: { token: ticketBeforeLogout } })) !== 'connected');

  // Socket ticket only in the handshake auth payload, never in the URL.
  const ticketB = JSON.parse((await call('/auth/socket-ticket', { token: deviceB })).full).ticket;
  expectTrue('socket ticket in the URL query is refused', (await trySocket({ query: { token: ticketB } })) !== 'connected');
  const ticketB2 = JSON.parse((await call('/auth/socket-ticket', { token: deviceB })).full).ticket;
  expectTrue('socket ticket in the handshake auth connects', (await trySocket({ auth: { token: ticketB2 } })) === 'connected');
  expectTrue('a session token is not accepted as a socket ticket', (await trySocket({ auth: { token: deviceB } })) !== 'connected');

  // Password change: needs the current password; signs out every other device.
  expectStatus('change password with the wrong current password', 400, await call('/auth/password', { method: 'POST', token: deviceB, body: { currentPassword: 'nope12345', newPassword: 'newpass123' } }));
  expectStatus('change password', 200, await call('/auth/password', { method: 'POST', token: deviceB, body: { currentPassword: 'password123', newPassword: 'newpass123' } }));
  expectStatus('device C after the password change → GET /auth/me', 401, await call('/auth/me', { token: deviceC }));
  expectStatus('device B (made the change) stays signed in', 200, await call('/auth/me', { token: deviceB }));
  expectStatus('old password no longer signs in', 401, { status: (await logIn('patient')).status });

  // Lockout: 5 wrong passwords lock the account, even for the right password.
  await signUp('donor', 'O+', 'lock');
  const wrong = [];
  for (let i = 0; i < 5; i++) wrong.push((await logIn('lock', 'wrongpass1')).status);
  expectTrue('5 wrong passwords: 401 ×4 then 429', wrong.join(',') === '401,401,401,401,429', wrong.join(','));
  expectStatus('right password while locked', 429, { status: (await logIn('lock')).status });
  const unknown = await call('/auth/login', { method: 'POST', body: { email: `${tag}.nobody@test.local`, password: 'x' } });
  expectStatus('unknown email gets the same answer as a wrong password', 401, unknown);
} finally {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || 'thaiconnect' });
  const db = mongoose.connection.db;
  const ids = (await db.collection('users').find({ email: { $regex: `^${tag}\\.` } }).toArray()).map((u) => u._id);
  await db.collection('sosalerts').deleteMany({ $or: [{ patientId: { $in: ids } }, { targetedDonor: { $in: ids } }] });
  for (const name of ['donorprofiles', 'achievements', 'donations']) {
    await db.collection(name).deleteMany({ $or: [{ userId: { $in: ids } }, { donorId: { $in: ids } }] });
  }
  await db.collection('sessions').deleteMany({ userId: { $in: ids } });
  const removed = await db.collection('users').deleteMany({ _id: { $in: ids } });
  await mongoose.disconnect();
  console.log(`cleanup: removed ${removed.deletedCount} test users`);
}

console.log(failures === 0 ? 'SECURITY PROBES: PASS' : `SECURITY PROBES: FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
