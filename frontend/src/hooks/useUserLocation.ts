'use client';

import { useCallback, useEffect, useState } from 'react';

export type UserLocation = {
  lat: number;
  lng: number;
  accuracy?: number; // metres, only for a live position
  // live: this device now · saved: last one on the account · manual: picked on
  // the map · approximate: from the internet connection (city level)
  source: 'live' | 'saved' | 'manual' | 'approximate';
  place?: string; // for approximate: the city it points to
  // Why a live reading wasn't possible, when this is a fallback.
  liveProblem?: Exclude<LocationStatus, 'locating' | 'ready'>;
};

// Why there is no location, so the page can say exactly how to fix it.
export type LocationStatus = 'locating' | 'ready' | 'denied' | 'unavailable' | 'timeout' | 'insecure';

export const LOCATION_HELP: Record<Exclude<LocationStatus, 'locating' | 'ready'>, string> = {
  denied:
    'Location is blocked for this site. Click the icon at the left of the address bar, set Location to "Allow", then try again.',
  unavailable:
    'Your device could not find its position. On a Mac, open System Settings → Privacy & Security → Location Services and turn it on for your browser. Or pick your spot on the map.',
  timeout: 'Finding your position took too long. Try again, or pick your spot on the map.',
  insecure: 'Location only works on a secure address. Open the app at http://localhost:3010 (or https), not an IP address.',
};

type LookupResult = { location: UserLocation | null; status: LocationStatus };

// One lookup is shared by everything on the page (dashboard, map, sidebar,
// SOS window). It is reused for a minute; "try again" or a manual pick
// replaces it for everyone at once.
const REUSE_FOR_MS = 60 * 1000;
let shared: { promise: Promise<LookupResult>; startedAt: number } | null = null;
const listeners = new Set<(result: LookupResult) => void>();

function publish(result: LookupResult) {
  shared = { promise: Promise.resolve(result), startedAt: Date.now() };
  listeners.forEach((listener) => listener(result));
}

// The sign-in itself is an httpOnly cookie that page code can't see; the saved
// profile in localStorage tells us someone is signed in. Without it (landing
// page, guest SOS) skip the account calls, which could only fail with a 401.
function signedIn(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(localStorage.getItem('user'));
  } catch {
    return false;
  }
}

function saveToAccount(lat: number, lng: number) {
  if (!signedIn()) return;
  fetch('/api/me/location', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ lat, lng }),
  }).catch(() => {});
}

// One reading from the browser. Resolves with a position or the error code.
function readPosition(options: PositionOptions): Promise<GeolocationPosition | GeolocationPositionError> {
  return new Promise((resolve) => navigator.geolocation.getCurrentPosition(resolve, resolve, options));
}

// Asks for a precise and a quick reading at the same time and takes the first
// position that comes back (the quick one is often ready in a second, the
// precise one can take much longer). Only fails when both fail.
async function readLive(): Promise<GeolocationPosition | GeolocationPositionError> {
  const precise = readPosition({ enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  const quick = readPosition({ enableHighAccuracy: false, timeout: 12000, maximumAge: 2 * 60 * 1000 });
  const first = await Promise.race([precise, quick]);
  if ('coords' in first) {
    // If the quick one won, show the precise one too when it arrives.
    if (first !== (await Promise.race([precise, Promise.resolve(null)]))) {
      // (next tick, so the first position is shown before this one)
      void precise.then((p) => {
        if ('coords' in p) setTimeout(() => followPosition(p.coords), 0);
      });
    }
    return first;
  }
  if (first.code === first.PERMISSION_DENIED) return first;
  const [a, b] = await Promise.all([precise, quick]);
  return 'coords' in a ? a : b;
}

type Problem = Exclude<LocationStatus, 'locating' | 'ready'>;

// Finds where the user really is, in this order:
//   1. a live reading from the device (GPS / Wi-Fi);
//   2. on page load only: the last location saved on the account;
//   3. a rough, city-level position from the internet connection.
// "Locate me" (fresh) skips 2, because the saved spot may be old or wrong.
// It never invents a location. If nothing works, status says why.
async function lookUpLocation(fresh: boolean): Promise<LookupResult> {
  let problem: Problem = 'unavailable';
  if (typeof window !== 'undefined' && !window.isSecureContext) problem = 'insecure';
  else if (typeof navigator !== 'undefined' && navigator.geolocation) {
    const reading = await readLive();
    if ('coords' in reading) {
      const { latitude, longitude, accuracy } = reading.coords;
      saveToAccount(latitude, longitude); // keeps SOS matching on the real position
      startFollowing(latitude, longitude, accuracy);
      return { location: { lat: latitude, lng: longitude, accuracy, source: 'live' }, status: 'ready' };
    }
    problem = reading.code === reading.PERMISSION_DENIED ? 'denied' : reading.code === reading.TIMEOUT ? 'timeout' : 'unavailable';
  }

  const saved = fresh ? null : await savedLocation();
  if (saved) return { location: { ...saved, source: 'saved', liveProblem: problem }, status: 'ready' };

  const approx = await approximateLocation();
  if (approx) {
    saveToAccount(approx.lat, approx.lng); // so donors and SOS can match on it
    return { location: { ...approx, source: 'approximate', liveProblem: problem }, status: 'ready' };
  }
  const anySaved = fresh ? await savedLocation() : null;
  if (anySaved) return { location: { ...anySaved, source: 'saved', liveProblem: problem }, status: 'ready' };
  return { location: null, status: problem };
}

// After the first live reading, keep watching the device while the page is
// open: the first fix is often rough (Wi-Fi), and the user may move. A new
// position is shown when it is clearly more accurate or 30 m or more away.
let watchId: number | null = null;
let followed: { lat: number; lng: number; accuracy: number; savedAt: number } | null = null;

function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const x = (bLng - aLng) * rad * Math.cos(((aLat + bLat) / 2) * rad);
  const y = (bLat - aLat) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

function startFollowing(lat: number, lng: number, accuracy: number) {
  followed = { lat, lng, accuracy, savedAt: Date.now() };
  if (watchId !== null || typeof navigator === 'undefined' || !navigator.geolocation) return;
  watchId = navigator.geolocation.watchPosition(
    ({ coords }) => followPosition(coords),
    () => {}, // errors here are ignored: the last good position stays on screen
    { enableHighAccuracy: true, maximumAge: 10000 },
  );
}

function followPosition(coords: GeolocationCoordinates) {
  // A manual pick wins until the user asks for their location again.
  if (!followed) return;
  const moved = distanceM(followed.lat, followed.lng, coords.latitude, coords.longitude);
  const sharper = coords.accuracy < followed.accuracy * 0.7;
  if (moved < 30 && !sharper) return;
  const savedAt = followed.savedAt;
  followed = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, savedAt };
  // Save to the account at most once a minute.
  if (Date.now() - savedAt > 60 * 1000) {
    followed.savedAt = Date.now();
    saveToAccount(coords.latitude, coords.longitude);
  }
  publish({ location: { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, source: 'live' }, status: 'ready' });
}

function stopFollowing() {
  followed = null;
}

async function savedLocation(): Promise<{ lat: number; lng: number } | null> {
  if (!signedIn()) return null;
  try {
    const res = await fetch('/api/auth/me', { credentials: 'include' });
    const saved = (await res.json())?.user?.location;
    if (saved && typeof saved.lat === 'number' && typeof saved.lng === 'number') return { lat: saved.lat, lng: saved.lng };
  } catch {
    // no saved location
  }
  return null;
}

async function approximateLocation(): Promise<{ lat: number; lng: number; place?: string } | null> {
  try {
    const res = await fetch('/api/location/approx');
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.lat === 'number' && typeof data.lng === 'number' ? { lat: data.lat, lng: data.lng, place: data.place } : null;
  } catch {
    return null;
  }
}

function sharedLookup(fresh: boolean): Promise<LookupResult> {
  if (fresh || !shared || Date.now() - shared.startedAt > REUSE_FOR_MS) {
    const promise = lookUpLocation(fresh);
    shared = { promise, startedAt: Date.now() };
    if (fresh) promise.then(publish); // tell every part of the page
  }
  return shared.promise;
}

export function useUserLocation() {
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [status, setStatus] = useState<LocationStatus>('locating');

  useEffect(() => {
    let active = true;
    const apply = (result: LookupResult) => {
      if (!active) return;
      setLocation(result.location);
      setStatus(result.status);
    };
    listeners.add(apply);
    sharedLookup(false).then(apply);

    // If the user allows location in the browser while the page is open,
    // look again straight away instead of waiting for "Try again".
    let permission: PermissionStatus | null = null;
    const onPermissionChange = () => {
      if (permission?.state === 'granted') {
        setStatus('locating');
        void sharedLookup(true);
      }
    };
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((p) => {
        if (!active) return;
        permission = p;
        p.addEventListener('change', onPermissionChange);
      })
      .catch(() => {});

    return () => {
      active = false;
      listeners.delete(apply);
      permission?.removeEventListener('change', onPermissionChange);
    };
  }, []);

  // "Use my location": ask the browser again instead of reusing the last answer.
  const retry = useCallback(() => {
    setStatus('locating');
    void sharedLookup(true);
  }, []);

  // The user picked their spot on the map: use it everywhere and save it.
  const setManualLocation = useCallback((lat: number, lng: number) => {
    stopFollowing();
    saveToAccount(lat, lng);
    publish({ location: { lat, lng, source: 'manual' }, status: 'ready' });
  }, []);

  return { location, status, retry, setManualLocation };
}
