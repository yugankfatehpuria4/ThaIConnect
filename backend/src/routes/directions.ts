// Map helpers: road directions between two points (/directions, from an OSRM
// routing server; set ROUTING_URL to use your own) and a rough position from
// the internet connection (/location/approx).

import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { anyRole, authMiddleware } from '../middleware/auth';
import { generalLimiter, locationLimiter } from '../middleware/rateLimits';

const router = Router();

// The public OSRM demo server: free, no key, but only for light use
// (about 1 request a second). Run your own for production.
const ROUTING_URL = (process.env.ROUTING_URL || 'https://router.project-osrm.org').replace(/\/$/, '');

const PointsSchema = z.object({
  fromLat: z.coerce.number().min(-90).max(90),
  fromLng: z.coerce.number().min(-180).max(180),
  toLat: z.coerce.number().min(-90).max(90),
  toLng: z.coerce.number().min(-180).max(180),
});

type OsrmResponse = {
  code: string;
  routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[];
};

router.get('/directions', authMiddleware, anyRole, generalLimiter, async (req: Request, res: Response) => {
  const parsed = PointsSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: 'fromLat, fromLng, toLat and toLng must be valid coordinates' });
  }
  const { fromLat, fromLng, toLat, toLng } = parsed.data;

  try {
    // OSRM takes "lng,lat" pairs.
    const url = `${ROUTING_URL}/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const data = (await response.json()) as OsrmResponse;
    const route = data.routes?.[0];
    if (!response.ok || data.code !== 'Ok' || !route) {
      return res.status(404).json({ error: 'No road route found between these points' });
    }

    return res.json({
      distanceKm: Number((route.distance / 1000).toFixed(1)),
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      // Leaflet wants [lat, lng]; OSRM's GeoJSON gives [lng, lat].
      path: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    });
  } catch (error) {
    console.error('Directions error:', error);
    return res.status(502).json({ error: 'The routing service is not reachable right now' });
  }
});

// Rough position from the user's internet connection, for when the browser
// can't give a real one (location off or blocked). City level only: it can be
// tens of km off, and the app labels it as approximate.
const PRIVATE_IP = /^(::1|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.|fc|fd)/;
// Public: a guest sending an SOS needs it too. Rate-limited per address.
router.get('/location/approx', locationLimiter, async (req: Request, res: Response) => {
  // Locally the request comes from this computer, so the service looks up our
  // own public address, which is the user's. Behind a proxy, req.ip is the user.
  const ip = req.ip && !PRIVATE_IP.test(req.ip) ? req.ip.replace(/^::ffff:/, '') : '';
  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(6000) });
    const data = (await response.json()) as { success?: boolean; latitude?: number; longitude?: number; city?: string; region?: string };
    if (!data.success || typeof data.latitude !== 'number' || typeof data.longitude !== 'number') {
      return res.status(404).json({ error: 'Could not estimate a location from the internet connection' });
    }
    return res.json({ lat: data.latitude, lng: data.longitude, place: [data.city, data.region].filter(Boolean).join(', ') });
  } catch {
    return res.status(502).json({ error: 'The location estimate service is not reachable' });
  }
});

export default router;
