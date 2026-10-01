import * as Location from 'expo-location';
import { api } from './api';

export type Coords = { lat: number; lng: number };

let lastCoords: Coords | null = null;
let lastSentAt = 0;
const MIN_INTERVAL_MS = 10 * 60 * 1000;

export function getLastCoords(): Coords | null {
  return lastCoords;
}

export type LocationResult = { status: 'shared'; coords: Coords } | { status: 'denied' } | { status: 'error' };

// Donors are matched to SOS alerts with a $near query on their saved location,
// so a donor with no location is never alerted. Foreground-only: we refresh it
// whenever the app is opened (throttled), no background tracking.
export async function shareLocation({ prompt, force = false }: { prompt: boolean; force?: boolean }): Promise<LocationResult> {
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted' && prompt) {
      ({ status } = await Location.requestForegroundPermissionsAsync());
    }
    if (status !== 'granted') return { status: 'denied' };

    if (!force && lastCoords && Date.now() - lastSentAt < MIN_INTERVAL_MS) {
      return { status: 'shared', coords: lastCoords };
    }

    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const coords = { lat: position.coords.latitude, lng: position.coords.longitude };
    await api('/me/location', { method: 'POST', body: coords });
    lastCoords = coords;
    lastSentAt = Date.now();
    return { status: 'shared', coords };
  } catch {
    return { status: 'error' };
  }
}

// Great-circle distance in km (same formula as backend/src/utils/haversine.ts).
export function distanceKm(a: Coords, b: Coords): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
