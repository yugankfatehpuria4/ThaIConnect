// End-to-end check of the core flow against the running backend (:5002):
// a patient sends an SOS, a nearby compatible donor gets it live, accepts it,
// the patient is told live, the patient confirms the donation, and the
// donation shows up in the donor's history, stats and badges.
//
//   node scripts/sos-flow.mjs
//
// Both test users sit in the middle of the Atlantic with no phone number, so
// no real donor is alerted and no SMS/WhatsApp is sent. They are deleted at the end.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fromBackend = createRequire(path.join(repo, 'backend/package.json'));
const mongoose = fromBackend('mongoose');
const { io } = createRequire(path.join(repo, 'frontend/package.json'))('socket.io-client');
fromBackend('dotenv').config({ path: path.join(repo, 'backend/.env'), quiet: true });

const API = 'http://127.0.0.1:5002/api';
const tag = `flow${Date.now()}`;
const SPOT = { lat: 0.5, lng: -30 }; // open ocean: no real donors nearby
let failures = 0;

function check(ok, label, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
}

async function call(pathname, token, { method = 'GET', body } = {}) {
  const res = await fetch(API + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Client-Type': 'mobile', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function signUp(role, bloodGroup, at) {
  const { data } = await call('/auth/register', null, {
    method: 'POST',
    body: { name: `Flow ${role}`, email: `${tag}.${role}@test.local`, password: 'password123', role, bloodGroup },
  });
  await call('/me/location', data.token, { method: 'POST', body: at });
  return { token: data.token, id: data.user?.id };
}

// Connects a live socket for a user and records every event it receives.
async function liveSocket(token) {
  const { data } = await call('/auth/socket-ticket', token);
  const socket = io('http://127.0.0.1:5002', { transports: ['websocket'], reconnection: false, auth: { token: data.ticket } });
  const events = [];
  socket.onAny((name, payload) => events.push({ name, payload }));
  await new Promise((resolve, reject) => {
    socket.on('connect', resolve);
    socket.on('connect_error', reject);
  });
  const waitFor = (name, ms = 5000) =>
    new Promise((resolve) => {
      const start = Date.now();
      const tick = () => {
        const hit = events.find((e) => e.name === name);
        if (hit) return resolve(hit.payload);
        if (Date.now() - start > ms) return resolve(null);
        setTimeout(tick, 100);
      };
      tick();
    });
  return { socket, waitFor };
}

try {
  // A+ patient; O+ donor 2 km away (O+ can give to A+).
  const patient = await signUp('patient', 'A+', SPOT);
  const donor = await signUp('donor', 'O+', { lat: SPOT.lat + 0.018, lng: SPOT.lng });
  const donorLive = await liveSocket(donor.token);
  const patientLive = await liveSocket(patient.token);

  // Matching: the patient sees the compatible donor nearby.
  const nearby = await call(`/donors/nearby?lat=${SPOT.lat}&lng=${SPOT.lng}&maxDistance=10000`, patient.token);
  check(Array.isArray(nearby.data) && nearby.data.some((d) => String(d._id) === donor.id), 'patient sees the compatible donor nearby', `${nearby.data.length} donor(s)`);

  // 1. SOS → donor gets it live.
  const sos = await call('/sos', patient.token, { method: 'POST', body: { bloodGroup: 'A+', hospital: 'Flow Test Hospital' } });
  const sosId = sos.data?.alert?._id;
  check(sos.status === 201 && Boolean(sosId), 'patient sends an SOS', `HTTP ${sos.status}`);
  const alert = await donorLive.waitFor('sos-alert');
  check(alert && String(alert.sosId) === String(sosId), 'donor receives the SOS live (socket)');

  // 2. It is in the donor's pending SOS alerts.
  const pending = await call('/donor/sos-alerts', donor.token);
  check(pending.data.some?.((a) => String(a._id) === String(sosId)), "SOS is in the donor's pending alerts");

  // 3. Donor accepts → patient is told live.
  const accept = await call('/sos/respond', donor.token, { method: 'POST', body: { sosId, response: 'accepted' } });
  check(accept.status === 200, 'donor accepts the SOS', `HTTP ${accept.status}`);
  const accepted = await patientLive.waitFor('sos-accepted');
  check(accepted && accepted.donorName === 'Flow donor', 'patient is told live that the donor accepted');

  // 4. Patient confirms the donation → donor is told live.
  const done = await call(`/sos/${sosId}/complete`, patient.token, { method: 'POST' });
  check(done.status === 200, 'patient confirms the donation', `HTTP ${done.status}`);
  check(Boolean(await donorLive.waitFor('donation-recorded')), 'donor is told live that the donation was recorded');
  const again = await call(`/sos/${sosId}/complete`, patient.token, { method: 'POST' });
  // A second tap is answered 200 "already recorded"; the history check below shows it was stored once.
  check(again.status === 200, 'confirming the same donation again changes nothing', `HTTP ${again.status}`);

  // 5. Real data on the donor's side.
  const history = await call('/donor/history', donor.token);
  check(history.data.length === 1 && history.data[0].hospitalName === 'Flow Test Hospital', 'donation is in the donor history');
  const stats = await call('/donor/dashboard', donor.token);
  check(stats.data.totalDonations === 1 && stats.data.daysUntilEligible >= 89 && stats.data.responseRate === '100%',
    'donor dashboard shows the donation, 90-day wait and response rate', JSON.stringify(stats.data));
  const badges = await call('/donor/achievements', donor.token);
  check(badges.data.badges?.includes('First Drop'), "donor earned the 'First Drop' badge");
  const patientList = await call('/sos', patient.token);
  const mine = patientList.data.find?.((a) => String(a._id) === String(sosId));
  check(mine?.status === 'completed' && mine?.acceptedDonor?.name === 'Flow donor', "patient's SOS history shows it completed with the donor");

  // 6. The donor just gave blood, so they are not matched again for 90 days.
  const after = await call(`/donors/nearby?lat=${SPOT.lat}&lng=${SPOT.lng}&maxDistance=10000`, patient.token);
  check(!after.data.some?.((d) => String(d._id) === donor.id), 'donor is not matched again during the 90-day wait');

  donorLive.socket.close();
  patientLive.socket.close();
} finally {
  await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || 'thaiconnect' });
  const db = mongoose.connection.db;
  const ids = (await db.collection('users').find({ email: { $regex: `^${tag}\\.` } }).toArray()).map((u) => u._id);
  await db.collection('sosalerts').deleteMany({ patientId: { $in: ids } });
  for (const name of ['donations', 'donorprofiles', 'achievements']) {
    await db.collection(name).deleteMany({ $or: [{ donorId: { $in: ids } }, { userId: { $in: ids } }] });
  }
  await db.collection('sessions').deleteMany({ userId: { $in: ids } });
  const removed = await db.collection('users').deleteMany({ _id: { $in: ids } });
  await mongoose.disconnect();
  console.log(`cleanup: removed ${removed.deletedCount} test users`);
}

console.log(failures === 0 ? 'SOS FLOW: PASS' : `SOS FLOW: FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
