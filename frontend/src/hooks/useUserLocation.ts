'use client';

import { useCallback, useEffect, useState } from 'react';

export type UserLocation = {
  lat: number;
  lng: number;
  accuracy?: number; // metres, only for a live position
  source: 'live' | 'saved';
};

export type LocationStatus = 'locating' | 'ready' | 'denied' | 'unavailable';

// Finds where the user really is:
//   1. the device's live position (and saves it to their account), or
//   2. the last position saved on their account, if the live one fails.
// It never invents a location. If neither exists, status says why.
export function useUserLocation() {
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [status, setStatus] = useState<LocationStatus>('locating');

  const fallBackToSavedLocation = useCallback(async (reason: LocationStatus) => {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'include' });
      const data = await res.json();
      const saved = data?.user?.location;
      if (saved && typeof saved.lat === 'number' && typeof saved.lng === 'number') {
        setLocation({ lat: saved.lat, lng: saved.lng, source: 'saved' });
        setStatus('ready');
        return;
      }
    } catch {
      // fall through to the reason below
    }
    setLocation(null);
    setStatus(reason);
  }, []);

  const findLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      void fallBackToSavedLocation('unavailable');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const live = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          source: 'live' as const,
        };
        setLocation(live);
        setStatus('ready');
        // Keep the account's location fresh so SOS matching uses it too.
        fetch('/api/me/location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ lat: live.lat, lng: live.lng }),
        }).catch(() => {});
      },
      (err) => {
        void fallBackToSavedLocation(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60 * 1000 },
    );
  }, [fallBackToSavedLocation]);

  // Start the lookup once the page has mounted.
  useEffect(() => {
    const timer = setTimeout(findLocation, 0);
    return () => clearTimeout(timer);
  }, [findLocation]);

  const retry = useCallback(() => {
    setStatus('locating');
    findLocation();
  }, [findLocation]);

  return { location, status, retry };
}
