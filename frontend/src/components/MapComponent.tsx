'use client';
// The donor map (Leaflet 2). Shows you, the compatible donors near you, and on
// request the road route to a donor with its distance and travel time.
//
// Leaflet works directly on a <div>, so the map is created once in an effect
// and the markers are redrawn whenever your location or the donors change.
import { useEffect, useRef, useState } from 'react';
import { Circle, DivIcon, LatLngBounds, LayerGroup, LeafletMap, Marker, Polyline, TileLayer } from 'leaflet';
import { LOCATION_HELP, type LocationStatus, type UserLocation } from '@/hooks/useUserLocation';

import 'leaflet/styles.css';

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
  /** Lets the user click their spot on the map when the device can't find it. */
  onPickLocation?: (lat: number, lng: number) => void;
};

type Route = { donorName: string; to: [number, number]; distanceKm: number; durationMin: number; path: [number, number][] };

// Map pictures (tiles) from OpenStreetMap. Its licence requires the credit line
// shown on the map. To use another provider, set NEXT_PUBLIC_MAP_TILE_URL and
// NEXT_PUBLIC_MAP_TILE_CREDIT in .env.local.
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_CREDIT =
  process.env.NEXT_PUBLIC_MAP_TILE_CREDIT ||
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Shown only while we don't know where the user is: India, zoomed out.
const OVERVIEW_CENTER: [number, number] = [22.5, 79];

const statusMessage = (status: LocationStatus) =>
  status === 'locating' || status === 'ready' ? 'Finding your location…' : LOCATION_HELP[status];

// Self-contained SVG pins: no image files to load.
function pin(color: string) {
  return new DivIcon({
    className: '',
    html: `<svg width="26" height="38" viewBox="0 0 26 38" xmlns="http://www.w3.org/2000/svg">
      <path d="M13 0C5.82 0 0 5.82 0 13c0 9.25 13 25 13 25s13-15.75 13-25C26 5.82 20.18 0 13 0z" fill="${color}"/>
      <circle cx="13" cy="13" r="4.5" fill="#ffffff"/></svg>`,
    iconSize: [26, 38],
    iconAnchor: [13, 38],
    popupAnchor: [0, -34],
  });
}

// Popup for a donor, built from text nodes so a donor's name can't inject HTML.
function donorPopup(donor: Donor, canRoute: boolean, onRoute: () => void): HTMLElement {
  const box = document.createElement('div');
  const name = document.createElement('strong');
  name.textContent = donor.name;
  box.append(name, document.createElement('br'), `Blood group: ${donor.bloodGroup || 'N/A'}`);
  if (donor.distance !== undefined) box.append(document.createElement('br'), `${donor.distance} km away`);
  if (canRoute) {
    const button = document.createElement('button');
    button.textContent = 'Show route';
    button.style.cssText = 'display:block;margin-top:6px;padding:4px 10px;border-radius:6px;background:#dc2626;color:#fff;font-size:12px;font-weight:600;cursor:pointer';
    button.addEventListener('click', onRoute);
    box.append(button);
  }
  return box;
}

export default function MapComponent({ userLocation, donors, status = 'ready', onRetry, onPickLocation }: MapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef<LayerGroup | null>(null);
  const routeLayerRef = useRef<LayerGroup | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // What the map was last zoomed to, so small position updates (the device
  // refining its fix) move your pin without yanking the map around.
  const lastFitRef = useRef('');

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current) return;
    const map = new LeafletMap(containerRef.current, { center: OVERVIEW_CENTER, zoom: 5, scrollWheelZoom: false });
    new TileLayer(TILE_URL, { attribution: TILE_CREDIT, maxZoom: 19 }).addTo(map);
    markersRef.current = new LayerGroup().addTo(map);
    routeLayerRef.current = new LayerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Asks the backend for the road route from you to a donor.
  const showRoute = async (donor: Donor, to: [number, number]) => {
    if (!userLocation) return;
    setRouteError(null);
    try {
      const q = new URLSearchParams({
        fromLat: String(userLocation.lat), fromLng: String(userLocation.lng),
        toLat: String(to[0]), toLng: String(to[1]),
      });
      const res = await fetch(`/api/directions?${q}`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'No route found');
      setRoute({ donorName: donor.name, to, distanceKm: data.distanceKm, durationMin: data.durationMin, path: data.path });
    } catch (err) {
      setRoute(null);
      setRouteError(err instanceof Error ? err.message : 'No route found');
    }
  };

  // Redraw you and the donors; zoom to fit everyone.
  const donorKey = donors.map((d) => `${d._id}:${d.location?.coordinates?.join(',')}`).join('|');
  useEffect(() => {
    const map = mapRef.current;
    const markers = markersRef.current;
    if (!map || !markers) return;
    markers.clearLayers();
    const points: [number, number][] = [];

    if (userLocation) {
      const here: [number, number] = [userLocation.lat, userLocation.lng];
      points.push(here);
      if (userLocation.accuracy) {
        new Circle(here, { radius: userLocation.accuracy, color: '#dc2626', fillOpacity: 0.08, weight: 1 }).addTo(markers);
      }
      // zIndexOffset keeps your pin on top, even when a donor is at the same spot.
      new Marker(here, { icon: pin('#dc2626'), zIndexOffset: 1000 })
        .bindPopup(userLocation.source === 'live' ? 'You are here' : 'Your last saved location')
        .addTo(markers);
    }

    for (const donor of donors) {
      const coords = donor.location?.coordinates;
      if (!Array.isArray(coords) || coords.length !== 2 || !coords[0] || !coords[1]) continue;
      const at: [number, number] = [coords[1], coords[0]]; // stored as [lng, lat]
      points.push(at);
      const marker = new Marker(at, { icon: pin('#2563eb') });
      marker.bindPopup(donorPopup(donor, Boolean(userLocation), () => {
        marker.closePopup();
        void showRoute(donor, at);
      }));
      marker.addTo(markers);
    }

    // Re-zoom only when the donors change or you moved about 100 m or more.
    const here = userLocation ? `${userLocation.lat.toFixed(3)},${userLocation.lng.toFixed(3)}` : '';
    const fitKey = `${here}|${donorKey}`;
    if (fitKey === lastFitRef.current) return;
    lastFitRef.current = fitKey;
    if (points.length === 1) map.setView(points[0], 14);
    else if (points.length > 1) map.fitBounds(new LatLngBounds(points), { padding: [40, 40], maxZoom: 15 });
    // showRoute only reads userLocation, which is already a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLocation, donorKey]);

  // "Pick on map": the next click on the map becomes the user's location.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !picking || !onPickLocation) return;
    const onClick = (event: { latlng: { lat: number; lng: number } }) => {
      onPickLocation(event.latlng.lat, event.latlng.lng);
      setPicking(false);
    };
    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [picking, onPickLocation]);

  // Draw (or clear) the route line.
  useEffect(() => {
    const layer = routeLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();
    if (!route) return;
    const line = new Polyline(route.path, { color: '#dc2626', weight: 5, opacity: 0.8 }).addTo(layer);
    map.fitBounds(line.getBounds(), { padding: [40, 40] });
  }, [route]);

  // Tell the user when the map isn't showing a precise, live position, and
  // (for fallbacks) why the live reading failed and how to fix it.
  const fix = userLocation?.liveProblem ? ` ${LOCATION_HELP[userLocation.liveProblem]}` : '';
  const positionNote = !userLocation
    ? null
    : userLocation.source === 'saved'
      ? `Showing your last saved location, not a live one.${fix}`
      : userLocation.source === 'approximate'
        ? `Approximate location from your internet connection${userLocation.place ? ` (${userLocation.place})` : ''}; it can be several km off.${fix}`
        : userLocation.source === 'manual'
          ? 'Using the spot you picked on the map.'
          : userLocation.accuracy && userLocation.accuracy > 1000
            ? `Your device's position is only accurate to about ${Math.round(userLocation.accuracy / 1000)} km. Turn on Wi-Fi or open this on your phone for a precise location.`
            : null;

  const googleMapsUrl = route
    ? `https://www.google.com/maps/dir/?api=1&destination=${route.to[0]},${route.to[1]}&travelmode=driving`
    : '';

  return (
    <div style={{ position: 'relative', height: '100%', width: '100%' }}>
      <div ref={containerRef} style={{ height: '100%', width: '100%', borderRadius: '12px', zIndex: 1 }} />

      {userLocation && !picking && (
        <div style={{ position: 'absolute', right: 8, bottom: 28, zIndex: 3 }} className="flex gap-2">
          {onPickLocation && (
            <button onClick={() => setPicking(true)} className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow hover:bg-gray-50">
              Pick on map
            </button>
          )}
          {onRetry && (
            <button onClick={onRetry} className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow hover:bg-gray-50">
              Locate me
            </button>
          )}
        </div>
      )}

      {positionNote && !route && !routeError && !picking && (
        <div
          style={{ position: 'absolute', left: 56, right: 8, top: 8, zIndex: 3 }}
          className="rounded-lg bg-amber-50/95 px-3 py-2 text-xs text-amber-800 shadow"
        >
          {positionNote}
        </div>
      )}

      {(route || routeError) && (
        <div
          style={{ position: 'absolute', left: 56, right: 8, top: 8, zIndex: 3 }}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/95 px-3 py-2 text-xs shadow"
        >
          {route ? (
            <span className="text-gray-800">
              To <strong>{route.donorName}</strong>: {route.distanceKm} km by road, about {route.durationMin} min
            </span>
          ) : (
            <span className="text-red-700">{routeError}</span>
          )}
          <span className="flex gap-2">
            {route && (
              <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer" className="rounded-md bg-red-600 px-2 py-1 font-semibold text-white">
                Navigate
              </a>
            )}
            <button
              onClick={() => { setRoute(null); setRouteError(null); }}
              className="rounded-md border border-gray-300 px-2 py-1 font-semibold text-gray-700"
            >
              Clear
            </button>
          </span>
        </div>
      )}

      {picking && (
        <div
          style={{ position: 'absolute', left: 56, right: 8, top: 8, zIndex: 3 }}
          className="flex items-center justify-between gap-2 rounded-lg bg-white/95 px-3 py-2 text-xs font-semibold text-gray-800 shadow"
        >
          Zoom in and click where you are.
          <button onClick={() => setPicking(false)} className="rounded-md border border-gray-300 px-2 py-1 text-gray-700">Cancel</button>
        </div>
      )}

      {!userLocation && !picking && (
        <div
          style={{ position: 'absolute', inset: 0, zIndex: 2, borderRadius: '12px' }}
          className="flex flex-col items-center justify-center gap-3 bg-white/80 p-6 text-center"
        >
          <p className="max-w-sm text-sm font-medium text-gray-700">{statusMessage(status)}</p>
          {status !== 'locating' && (
            <div className="flex gap-2">
              {onRetry && (
                <button onClick={onRetry} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700">
                  Try again
                </button>
              )}
              {onPickLocation && (
                <button onClick={() => setPicking(true)} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                  Pick on map
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
