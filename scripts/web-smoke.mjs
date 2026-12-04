// Web smoke suite: run it after every change to make sure the web app still
// works end to end. Needs the backend (:5002), AI service (:5001) and web app
// (:3010) running. It creates two throwaway accounts and deletes them at the end.
//
//   node scripts/web-smoke.mjs
//
// The production build check (`npx next build` in frontend/) and the browser
// console check are run separately.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fromBackend = createRequire(path.join(repo, 'backend/package.json'));
const fromFrontend = createRequire(path.join(repo, 'frontend/package.json'));
const mongoose = fromBackend('mongoose');
const { io } = fromFrontend('socket.io-client');
fromBackend('dotenv').config({ path: path.join(repo, 'backend/.env'), quiet: true });
const aiKey = fromBackend('dotenv').parse(await import('node:fs').then((fs) => fs.readFileSync(path.join(repo, 'ai-service/.env')))).AI_SERVICE_API_KEY;

const WEB = 'http://localhost:3010';
const API = 'http://127.0.0.1:5002';
const AI = 'http://127.0.0.1:5001';
const tag = `smoke${Date.now()}`;

let failures = 0;
function check(passed, label, detail = '') {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
  if (!passed) failures++;
}

// Talks to the web app the way the browser does: same origin, cookie session.
async function web(pathname, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(WEB + pathname, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* HTML page */ }
  return { status: res.status, json, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
}

async function signUpAndLogIn(role, bloodGroup) {
  const email = `${tag}.${role}@test.local`;
  await web('/api/auth/register', { method: 'POST', body: { name: `Smoke ${role}`, email, password: 'password123', role, bloodGroup } });
  return web('/api/auth/login', { method: 'POST', body: { email, password: 'password123' } });
}

try {
  const health = await fetch(`${API}/`).then((r) => r.json()).catch(() => null);
  check(health?.db === 'connected', 'backend is up and connected to the database', JSON.stringify(health));

  const prediction = await fetch(`${AI}/api/ml/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': aiKey },
    body: JSON.stringify({ age: 22, gender: 'Female', hemoglobin: 9.1, rbc: 5.6, mcv: 64, mch: 19.5, mchc: 30.5, rdw: 15.8, hct: 30, platelets: 250, wbc: 7, avg_cycle_days: 21 }),
  }).then((r) => r.json()).catch(() => null);
  const p = prediction?.predictions;
  check(Boolean(p?.anemiaType && p?.thalassaemiaScreen), 'AI service loads its models and predicts', p ? `${p.anemiaType}, screen flagged=${p.thalassaemiaScreen.flagged}` : 'no response');

  const patientLogin = await signUpAndLogIn('patient', 'A+');
  const patientCookie = patientLogin.cookie;
  const patientMe = await web('/api/auth/me', { cookie: patientCookie });
  const patientPage = await web('/dashboard/patient', { cookie: patientCookie });
  check(patientLogin.status === 200 && patientMe.json?.user?.role === 'patient' && patientPage.status === 200,
    'patient logs in and opens the dashboard', `login ${patientLogin.status}, role ${patientMe.json?.user?.role}, page ${patientPage.status}`);

  const donorLogin = await signUpAndLogIn('donor', 'A+');
  const donorCookie = donorLogin.cookie;
  const donorMe = await web('/api/auth/me', { cookie: donorCookie });
  const donorStats = await web('/api/donor/dashboard', { cookie: donorCookie });
  const donorPage = await web('/dashboard/donor', { cookie: donorCookie });
  check(donorLogin.status === 200 && donorMe.json?.user?.role === 'donor' && donorStats.status === 200 && donorPage.status === 200,
    'donor logs in and opens the dashboard', `login ${donorLogin.status}, stats ${donorStats.status}, page ${donorPage.status}`);

  const donorId = donorMe.json?.user?.id;

  // Before the patient shares a location, the request should be refused politely.
  const noLocation = await web('/api/patient/donation-request', { method: 'POST', cookie: patientCookie, body: { donorId } });
  check(noLocation.status === 400 && /location/i.test(noLocation.json?.error || ''),
    'request without a location gets a clear message, not a crash', `HTTP ${noLocation.status}`);

  // The web app saves the browser's location after login, so do the same here.
  await web('/api/me/location', { method: 'POST', cookie: patientCookie, body: { lat: 26.9124, lng: 75.7873 } });
  const request = await web('/api/patient/donation-request', { method: 'POST', cookie: patientCookie, body: { donorId, hospital: 'SMS Hospital, Jaipur' } });
  const mine = await web('/api/sos', { cookie: patientCookie });
  const saved = Array.isArray(mine.json) && mine.json.find((s) => s._id === request.json?.requestId);
  check(request.status === 201 && Boolean(saved), 'patient creates a blood request and it is saved', `create ${request.status}, found in list: ${Boolean(saved)}`);

  const ticket = await web('/api/auth/socket-ticket', { cookie: donorCookie });
  const socket = io(API, { transports: ['websocket'], auth: { token: ticket.json?.ticket } });
  const connected = await new Promise((resolve) => {
    socket.on('connect', () => resolve(true));
    socket.on('connect_error', () => resolve(false));
    setTimeout(() => resolve(false), 8000);
  });
  socket.disconnect();
  check(connected, 'socket connects with a ticket from the web session');
} finally {
  // Remove everything this run created.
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

console.log(failures === 0 ? 'WEB SMOKE: PASS' : `WEB SMOKE: FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
