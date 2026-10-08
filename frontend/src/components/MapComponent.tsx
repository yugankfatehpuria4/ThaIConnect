'use client';
import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { LocationStatus, UserLocation } from '@/hooks/useUserLocation';

import 'leaflet/dist/leaflet.css';

// Self-contained SVG pin markers — no external CDN/image dependency, so they
// always render and don't violate a strict CSP.
function pinIcon(color: string) {
  const svg = `<svg width="26" height="38" viewBox="0 0 26 38" xmlns="http://www.w3.org/2000/svg">
    <path d="M13 0C5.82 0 0 5.82 0 13c0 9.25 13 25 13 25s13-15.75 13-25C26 5.82 20.18 0 13 0z" fill="${color}"/>
    <circle cx="13" cy="13" r="4.5" fill="#ffffff"/>
  </svg>`;
  return L.divIcon({
    className: '',
    html: svg,
    iconSize: [26, 38],
    iconAnchor: [13, 38],
    popupAnchor: [0, -34],
  });
}

const donorIcon = pinIcon('#2563eb'); // donors (blue)
const youIcon = pinIcon('#dc2626');   // the current user (red)

type Donor = {
  _id: string;
  name: string;
  bloodGroup?: string;
  distance?: string | number;
  location?: { coordinates: [number, number] };
};

type MapProps = {
  userLocation: UserLocation | null;
  donors: Donor[];
  status?: LocationStatus;
  onRetry?: () => void;
};

// Shown only while we don't know where the user is. India, zoomed out.
const OVERVIEW_CENTER: [number, number] = [22.5, 79];

// Zooms to fit the user and every donor, so nothing is off-screen.
function FitToMarkers({ points }: { points: [number, number][] }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
    } else {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
    }
    // Only refit when the set of markers actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

const STATUS_MESSAGE: Record<LocationStatus, string> = {
  locating: 'Finding your location…',
  ready: '',
  denied: 'Location access is turned off. Allow it in your browser to see donors near you.',
  unavailable: "We couldn't get your location. Check your connection or device settings.",
};

export default function MapComponent({ userLocation, donors, status = 'ready', onRetry }: MapProps) {
  const donorPoints = donors
    .map((d) => d.location?.coordinates)
    .filter((c): c is [number, number] => Array.isArray(c) && c.length === 2 && Boolean(c[0]) && Boolean(c[1]))
    .map(([lng, lat]) => [lat, lng] as [number, number]);

  const points: [number, number][] = userLocation
    ? [[userLocation.lat, userLocation.lng], ...donorPoints]
    : donorPoints;

  return (
    <div style={{ position: 'relative', height: '100%', width: '100%' }}>
      <MapContainer
        center={userLocation ? [userLocation.lat, userLocation.lng] : OVERVIEW_CENTER}
        zoom={userLocation ? 14 : 5}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%', borderRadius: '12px', zIndex: 1 }}
      >
        <FitToMarkers points={points} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {userLocation && (
          <>
            {userLocation.accuracy ? (
              <Circle
                center={[userLocation.lat, userLocation.lng]}
                radius={userLocation.accuracy}
                pathOptions={{ color: '#dc2626', fillOpacity: 0.08, weight: 1 }}
              />
            ) : null}
            <Marker position={[userLocation.lat, userLocation.lng]} icon={youIcon}>
              <Popup>
                {userLocation.source === 'live' ? 'You are here' : 'Your last saved location'}
                {userLocation.accuracy ? <><br />Accurate to about {Math.round(userLocation.accuracy)} m</> : null}
              </Popup>
            </Marker>
          </>
        )}
        {donors.map((d) => {
          const coords = d.location?.coordinates;
          if (!coords || !coords[0] || !coords[1]) return null;
          const [lng, lat] = coords;
          return (
            <Marker key={d._id} position={[lat, lng]} icon={donorIcon}>
              <Popup>
                <strong>{d.name}</strong><br />
                Blood group: {d.bloodGroup || 'N/A'}
                {d.distance !== undefined ? <><br />{d.distance} km away</> : null}
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {!userLocation && (
        <div
          style={{ position: 'absolute', inset: 0, zIndex: 2, borderRadius: '12px' }}
          className="flex flex-col items-center justify-center gap-3 bg-white/80 p-6 text-center"
        >
          <p className="max-w-xs text-sm font-medium text-gray-700">{STATUS_MESSAGE[status]}</p>
          {status !== 'locating' && onRetry ? (
            <button onClick={onRetry} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700">
              Use my location
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
