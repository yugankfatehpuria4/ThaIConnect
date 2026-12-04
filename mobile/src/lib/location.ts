import * as Location from 'expo-location';
import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api';

export type Coords = { lat: number; lng: number };

// The phone's current position, shared by every screen. Screens read it with
// useCurrentCoords(), so they redraw as soon as a (better) position arrives.
let current: Coords | null = null;
let readAt = 0;
const listeners = new Set<() => void>();

function setCurrent(coords: Coords) {
  current = coords;
  readAt = Date.now();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getLastCoords(): Coords | null {
  return current;
}

// The saved position on the server, so donor matching uses where the phone is.
// Sent when asked to (force), after 10 minutes, or after moving 100 m or more.
let sent: Coords | null = null;
let sentAt = 0;
const SEND_EVERY_MS = 10 * 60 * 1000;

async function sendToServer(coords: Coords, force: boolean) {
  const moved = sent ? distanceKm(sent, coords) * 1000 : Infinity;
  if (!force && moved < 100 && Date.now() - sentAt < SEND_EVERY_MS) return;
  await api('/me/location', { method: 'POST', body: coords });
  sent = coords;
  sentAt = Date.now();
}

export type LocationResult =
  | { status: 'shared'; coords: Coords }
  | { status: 'denied' } // the app is not allowed to use location
  | { status: 'off' } // location (GPS) is turned off on the phone
  | { status: 'error' };

const toCoords = (p: Location.LocationObject): Coords => ({ lat: p.coords.latitude, lng: p.coords.longitude });

// Gives up on a reading that hangs (some Android phones never answer indoors).
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

// Reads the phone's position:
//   1. the last position the phone already knows (instant), if recent, so the
//      map has something to show straight away;
//   2. a fresh, precise GPS reading (up to 15 s), then a rougher one (10 s);
//   3. if both fail, the last known position of any age.
// Donors are matched to SOS alerts with a $near query on their saved location,
// so the result is also saved to the account. Foreground only: there is no
// background tracking.
export async function shareLocation({ prompt, force = false }: { prompt: boolean; force?: boolean }): Promise<LocationResult> {
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted' && prompt) {
      ({ status } = await Location.requestForegroundPermissionsAsync());
    }
    if (status !== 'granted') return { status: 'denied' };

    // A reading from the last two minutes is still good unless asked for a new one.
    if (!force && current && Date.now() - readAt < 2 * 60 * 1000) {
      void sendToServer(current, false).catch(() => undefined);
      return { status: 'shared', coords: current };
    }

    const servicesOn = await Location.hasServicesEnabledAsync().catch(() => true);
    if (!servicesOn) return { status: 'off' };

    const known = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000 }).catch(() => null);
    if (known) setCurrent(toCoords(known));

    const fresh =
      (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), 15000).catch(() => null)) ??
      (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 10000).catch(() => null)) ??
      (await Location.getLastKnownPositionAsync().catch(() => null));
    if (!fresh) return current ? { status: 'shared', coords: current } : { status: 'error' };

    const coords = toCoords(fresh);
    setCurrent(coords);
    // Showing the position must not depend on the upload; it is retried later.
    await sendToServer(coords, force).catch(() => undefined);
    return { status: 'shared', coords };
  } catch {
    return current ? { status: 'shared', coords: current } : { status: 'error' };
  }
}

// The current position for a screen. With `follow`, the phone's position is
// also watched while the screen is open, so the map keeps up as you move.
export function useCurrentCoords({ follow = false }: { follow?: boolean } = {}): Coords | null {
  const coords = useSyncExternalStore(subscribe, getLastCoords, getLastCoords);

  useEffect(() => {
    // Make sure there is a reading (no permission prompt from here).
    void shareLocation({ prompt: false });
    if (!follow) return;
    let watcher: Location.LocationSubscription | null = null;
    let active = true;
    void (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted' || !active) return;
      watcher = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 25, timeInterval: 10000 },
        (position) => {
          const next = toCoords(position);
          setCurrent(next);
          void sendToServer(next, false).catch(() => undefined);
        },
      ).catch(() => null);
      if (!active) watcher?.remove();
    })();
    return () => {
      active = false;
      watcher?.remove();
    };
  }, [follow]);

  return coords;
}

// Great-circle distance in km (same formula as backend/src/utils/haversine.ts).
export function distanceKm(a: Coords, b: Coords): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
