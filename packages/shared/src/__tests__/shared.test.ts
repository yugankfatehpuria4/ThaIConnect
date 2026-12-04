import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOOD_GROUPS, isBloodGroup, isRole } from '../types';
import { isCompatible } from '../logic/bloodCompatibility';
import { ChangePasswordSchema, LoginSchema, PasswordSchema, ProfileUpdateSchema, RegisterSchema } from '../validation';
import { ApiError, createApiClient } from '../api-client';

test('O- is the universal red-cell donor and AB+ the universal recipient', () => {
  for (const g of BLOOD_GROUPS) {
    assert.equal(isCompatible('O-', g), true, `O- → ${g}`);
    assert.equal(isCompatible(g, 'AB+'), true, `${g} → AB+`);
  }
  assert.equal(isCompatible('A+', 'O+'), false);
  assert.equal(isCompatible('B+', 'A+'), false);
  assert.equal(isCompatible('AB+', 'AB-'), false);
});

test('type guards reject unknown values', () => {
  assert.equal(isBloodGroup('B+'), true);
  assert.equal(isBloodGroup('C+'), false);
  assert.equal(isRole('admin'), true);
  assert.equal(isRole('superuser'), false);
});

test('self-registration cannot request the admin role', () => {
  const r = RegisterSchema.safeParse({ name: 'Ana', email: 'a@b.co', password: 'password123', role: 'admin' });
  assert.equal(r.success, false);
});

test('login requires an email and a password', () => {
  assert.equal(LoginSchema.safeParse({ email: 'not-an-email', password: 'x' }).success, false);
  assert.equal(LoginSchema.safeParse({ email: 'a@b.co', password: '' }).success, false);
  assert.equal(LoginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success, true);
});

test('profile update ignores unknown fields and rejects an empty patch', () => {
  const r = ProfileUpdateSchema.safeParse({ lastDonated: '2020-01-01' });
  assert.equal(r.success, false);
});

test('api client maps transport failures to a friendly ApiError', async () => {
  const api = createApiClient({
    baseUrl: 'http://example.invalid',
    fetchImpl: (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch,
  });
  await assert.rejects(api.auth.me(), (e: unknown) => e instanceof ApiError && e.status === 0 && e.code === 'network');
});

test('api client sends the bearer token and client type, and surfaces server errors', async () => {
  let seen: { url?: string; headers?: Record<string, string> } = {};
  const api = createApiClient({
    baseUrl: 'https://api.test/',
    clientType: 'mobile',
    getToken: () => 'tok',
    fetchImpl: (async (url: string, init: RequestInit) => {
      seen = { url, headers: init.headers as Record<string, string> };
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 });
    }) as unknown as typeof fetch,
  });
  await assert.rejects(api.donor.dashboard(), (e: unknown) => e instanceof ApiError && e.status === 403 && e.message === 'Forbidden');
  assert.equal(seen.url, 'https://api.test/api/donor/dashboard');
  assert.equal(seen.headers?.Authorization, 'Bearer tok');
  assert.equal(seen.headers?.['X-Client-Type'], 'mobile');
});

test('mobile numbers are stored as +91XXXXXXXXXX', async () => {
  const { normalizePhone } = await import('../logic/phone');
  assert.equal(normalizePhone('98765 43210'), '+919876543210');
  assert.equal(normalizePhone('09876543210'), '+919876543210');
  assert.equal(normalizePhone('919876543210'), '+919876543210');
  assert.equal(normalizePhone('+91 98765-43210'), '+919876543210');
  assert.equal(normalizePhone('+1 415 523 8886'), '+14155238886');
  assert.equal(normalizePhone('12345'), null);
  assert.equal(normalizePhone('5876543210'), null); // Indian mobiles start with 6-9
  assert.equal(normalizePhone(''), null);
});

test('signup accepts a blank phone but rejects a fake one', () => {
  const base = { name: 'Ana Sharma', email: 'a@b.co', password: 'password123', role: 'donor' as const };
  assert.equal(RegisterSchema.safeParse({ ...base, phone: '' }).success, true);
  const ok = RegisterSchema.safeParse({ ...base, phone: '98765 43210' });
  assert.equal(ok.success && ok.data.phone, '+919876543210');
  assert.equal(RegisterSchema.safeParse({ ...base, phone: '123' }).success, false);
});

test('calculateDistance and getNearbyHospitals rank hospitals accurately by reach-out distance', async () => {
  const { calculateDistance } = await import('../logic/distance');
  const { getNearbyHospitals } = await import('../data/hospitals');

  // Near AIIMS Delhi: ~28.5672, 77.2100
  const dSelf = calculateDistance(28.5672, 77.2100, 28.5672, 77.2100);
  assert.equal(Math.round(dSelf), 0);

  // Near Safdarjung (approx 0.3-0.5 km from AIIMS)
  const dSafdarjung = calculateDistance(28.5672, 77.2100, 28.5684, 77.2072);
  assert.ok(dSafdarjung < 1.0);

  const nearby = getNearbyHospitals(28.5672, 77.2100, 3);
  assert.equal(nearby.length, 3);
  assert.equal(nearby[0].id, 'aiims-delhi');
  assert.ok(nearby[0].distanceKm <= 0.1);
  assert.ok(nearby[1].distanceKm > 0);
  assert.ok(nearby[1].distanceKm <= nearby[2].distanceKm);
});

test('SosCreateSchema accepts optional coordinates and hospital name', async () => {
  const { SosCreateSchema } = await import('../validation');
  const res = SosCreateSchema.safeParse({
    bloodGroup: 'A+',
    hospital: 'AIIMS New Delhi',
    lat: 28.5672,
    lng: 77.2100,
  });
  assert.equal(res.success, true);
  if (res.success) {
    assert.equal(res.data.hospital, 'AIIMS New Delhi');
    assert.equal(res.data.lat, 28.5672);
  }
});

test('SosPublicCreateSchema validates guest emergency submissions without login credentials', async () => {
  const { SosPublicCreateSchema } = await import('../validation');
  const valid = SosPublicCreateSchema.safeParse({
    patientName: 'Rahul Verma',
    phone: '+919876543210',
    patientAge: 24,
    emergencyReason: 'Sudden Hb drop, needs immediate transfusion',
    bloodGroup: 'A-',
    hospital: 'SMS Hospital (Sawai Man Singh)',
    lat: 26.8973,
    lng: 75.8184,
  });
  assert.equal(valid.success, true);

  const missingName = SosPublicCreateSchema.safeParse({
    patientName: '',
    phone: '+919876543210',
    bloodGroup: 'A-',
    hospital: 'SMS Hospital',
    lat: 26.8973,
    lng: 75.8184,
  });
  assert.equal(missingName.success, false);
});

test('PasswordSchema needs 8-128 characters with a letter and a number', () => {
  assert.equal(PasswordSchema.safeParse('abcdefg1').success, true);
  assert.equal(PasswordSchema.safeParse('abc1').success, false); // too short
  assert.equal(PasswordSchema.safeParse('abcdefgh').success, false); // no number
  assert.equal(PasswordSchema.safeParse('12345678').success, false); // no letter
  assert.equal(PasswordSchema.safeParse('a1'.repeat(65)).success, false); // 130 chars
});

test('ChangePasswordSchema rejects reusing the current password', () => {
  assert.equal(ChangePasswordSchema.safeParse({ currentPassword: 'old', newPassword: 'newpass12' }).success, true);
  assert.equal(ChangePasswordSchema.safeParse({ currentPassword: 'samepass1', newPassword: 'samepass1' }).success, false);
  assert.equal(ChangePasswordSchema.safeParse({ currentPassword: '', newPassword: 'newpass12' }).success, false);
});

test('RegisterSchema applies the password policy', () => {
  const base = { name: 'Test User', email: 't@test.local', role: 'donor' as const };
  assert.equal(RegisterSchema.safeParse({ ...base, password: 'password' }).success, false);
  assert.equal(RegisterSchema.safeParse({ ...base, password: 'password1' }).success, true);
});
