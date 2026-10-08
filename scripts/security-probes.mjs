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
  return { status: res.status, body: (await res.text()).slice(0, 90) };
}

function expectStatus(label, expected, result) {
  const ok = result.status === expected;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(result.status).padEnd(3)} (want ${expected})  ${label}`);
}

async function signUp(role, bloodGroup) {
  const res = await fetch(`${API}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-Type': 'mobile' },
    body: JSON.stringify({ name: `Probe ${role}`, email: `${tag}.${role}@test.local`, password: 'password123', role, bloodGroup }),
  });
  return (await res.json()).token;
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
} finally {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const ids = (await db.collection('users').find({ email: { $regex: `^${tag}\\.` } }).toArray()).map((u) => u._id);
  await db.collection('sosalerts').deleteMany({ $or: [{ patientId: { $in: ids } }, { targetedDonor: { $in: ids } }] });
  for (const name of ['donorprofiles', 'achievements', 'donations']) {
    await db.collection(name).deleteMany({ $or: [{ userId: { $in: ids } }, { donorId: { $in: ids } }] });
  }
  const removed = await db.collection('users').deleteMany({ _id: { $in: ids } });
  await mongoose.disconnect();
  console.log(`cleanup: removed ${removed.deletedCount} test users`);
}

console.log(failures === 0 ? 'SECURITY PROBES: PASS' : `SECURITY PROBES: FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
