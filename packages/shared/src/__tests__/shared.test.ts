import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOOD_GROUPS, isBloodGroup, isRole } from '../types';
import { isCompatible } from '../logic/bloodCompatibility';
import { LoginSchema, ProfileUpdateSchema, RegisterSchema } from '../validation';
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
