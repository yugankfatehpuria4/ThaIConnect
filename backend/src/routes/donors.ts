// Finding donors: lists, profiles, nearby search and matching (/donors/*, /match).

import { Router, type Request, type Response } from 'express';
import User from '../models/User';
import { matchDonors } from '../services/matchingService';
import { BloodGroup, DonorProfile } from '../types/matching';
import { isCompatible } from '@thalai/shared';
import { calculateDistance } from '../utils/haversine';
import { authMiddleware, requireRole } from '../middleware/auth';
import { generalLimiter } from '../middleware/rateLimits';
import {
  isBloodGroup,
  isPatientInput,
  mapUserToDonorProfile,
  parsePagination,
  parseQueryOrBody,
  eligibleToDonateFilter,
} from './helpers';

const router = Router();


// Get all donors — now requires auth (issue #3)
router.get('/donors', authMiddleware, requireRole('patient', 'admin'), generalLimiter, async (req: Request, res: Response) => {
  try {
    const { limit, skip } = parsePagination(req);
    const donors = await User.find({ role: 'donor' })
      .select('name role bloodGroup location avail lastDonated donationsCount score initials')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .exec();
    res.json(donors);
  } catch {
    res.status(500).json({ error: 'Failed to fetch donors' });
  }
});

// ─── Donor Profile ────────────────────────────────────────────────────────────
router.get('/donors/:id/profile', authMiddleware, requireRole('patient', 'admin'), async (req: Request, res: Response) => {
  try {
    const donor = await User.findOne({ _id: req.params.id, role: 'donor' })
      .select('name bloodGroup avail location lastDonated donationsCount score initials email')
      .lean().exec();
    if (!donor) return res.status(404).json({ error: 'Donor not found' });
    return res.json({
      _id: String(donor._id),
      name: donor.name,
      bloodGroup: donor.bloodGroup || 'Unknown',
      availability: donor.avail || 'Available',
      donationsCount: donor.donationsCount || 0,
      score: donor.score || 0,
      lastDonated: donor.lastDonated || null,
      initials: donor.initials || donor.name.slice(0, 2).toUpperCase(),
      location: donor.location,
      contactMasked: donor.email ? `${String(donor.email).slice(0, 3)}***` : null,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to fetch donor profile' });
  }
});

// Nearby donors — now requires auth (issue #5)
router.get('/donors/nearby', authMiddleware, requireRole('patient', 'admin'), generalLimiter, async (req: Request, res: Response) => {
  const { lat, lng, bloodGroup, maxDistance = 10000 } = req.query;
  const latNum = Number(lat);
  const lngNum = Number(lng);
  const maxDistanceNum = Number(maxDistance);
  const requestedBloodGroup = typeof bloodGroup === 'string' && bloodGroup !== 'all'
    ? bloodGroup.toUpperCase()
    : undefined;

  if (
    !Number.isFinite(latNum) ||
    !Number.isFinite(lngNum) ||
    latNum < -90 ||
    latNum > 90 ||
    lngNum < -180 ||
    lngNum > 180
  ) {
    return res.status(400).json({ error: 'Valid lat and lng are required' });
  }

  if (!Number.isFinite(maxDistanceNum) || maxDistanceNum <= 0 || maxDistanceNum > 750000) {
    return res.status(400).json({ error: 'maxDistance must be between 1 and 750000 meters (750 km)' });
  }

  if (requestedBloodGroup && !isBloodGroup(requestedBloodGroup)) {
    return res.status(400).json({ error: 'Invalid bloodGroup' });
  }
  // A patient only sees donors who can give to them: their own blood group
  // unless they ask for another. Admins see every donor unless they ask.
  const user = req.user!;
  const ownBloodGroup = user.role === 'patient' && isBloodGroup(user.bloodGroup) ? user.bloodGroup : undefined;
  const compatibleBloodGroup = (requestedBloodGroup as BloodGroup | undefined) ?? ownBloodGroup;

  try {
    const query: any = {
      role: 'donor',
      // Only truly-available donors. A donor who accepted a request is set to
      // 'Maybe' (committed) and thus drops out of find-donors here.
      avail: 'Available',
      ...eligibleToDonateFilter(),
      location: { $near: { $geometry: { type: 'Point', coordinates: [lngNum, latNum] }, $maxDistance: maxDistanceNum } },
    };

    // Nearest first; enough for the list and the map even over a wide radius.
    const donors = await User.find(query).limit(50).exec();
    const compatibleDonors = compatibleBloodGroup
      ? donors.filter((donor) => isBloodGroup(donor.bloodGroup) && isCompatible(donor.bloodGroup, compatibleBloodGroup))
      : donors;

    const formattedDonors = compatibleDonors.map((d: any) => {
      const donorLat = d.location?.coordinates?.[1] || 0;
      const donorLng = d.location?.coordinates?.[0] || 0;
      const dist = calculateDistance(latNum, lngNum, donorLat, donorLng);
      const compScore = compatibleBloodGroup ? 1 : 0.8;
      const distFactor = Math.max(0, 1 - dist / (maxDistanceNum / 1000));
      const donCountFactor = Math.min(1, (d.donationsCount || 0) / 10);
      const availFactor = d.avail === 'Available' ? 1 : 0.5;
      const rawScore = 0.4 * compScore + 0.3 * distFactor + 0.2 * donCountFactor + 0.1 * availFactor;
      return {
        _id: d._id, name: d.name, bloodGroup: d.bloodGroup, location: d.location,
        distance: dist.toFixed(1), lastDonated: d.lastDonated, donationCount: d.donationsCount,
        status: d.avail, initials: d.initials, score: parseFloat((rawScore * 100).toFixed(1)),
      };
    }).sort((a, b) => b.score - a.score);

    res.json(formattedDonors);
  } catch (error) {
    console.error('Nearby error:', error);
    res.status(500).json({ error: 'Failed to fetch nearby donors' });
  }
});

// ─── Matching Routes — now requires auth (issue #4) ───────────────────────────
router.get('/match', authMiddleware, requireRole('patient', 'admin'), generalLimiter, async (req: Request, res: Response) => {
  const { bloodGroup, lat, lng } = parseQueryOrBody(req);
  if (!isBloodGroup(bloodGroup) || typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return res.status(400).json({ success: false, error: 'Invalid query. Use GET /api/match?bloodGroup=A%2B&lat=28.6139&lng=77.2090' });
  }

  try {
    const dbDonors = await User.find({ role: 'donor' }).lean().exec();
    const normalizedDonors = dbDonors.map(mapUserToDonorProfile).filter((d): d is DonorProfile => d !== null);
    const matches = matchDonors({ bloodGroup, location: { lat, lng } }, normalizedDonors);
    return res.json({ success: true, count: matches.length, source: 'database', matches });
  } catch (error) {
    console.error('Match GET error:', error);
    return res.status(500).json({ success: false, error: 'Failed to run matching engine' });
  }
});

router.post('/match', authMiddleware, requireRole('patient', 'admin'), generalLimiter, async (req: Request, res: Response) => {
  if (!isPatientInput(req.body)) {
    return res.status(400).json({ success: false, error: 'Invalid payload. Expected { bloodGroup, location: { lat, lng } }' });
  }

  try {
    const dbDonors = await User.find({ role: 'donor' }).lean().exec();
    const normalizedDonors = dbDonors.map(mapUserToDonorProfile).filter((d): d is DonorProfile => d !== null);
    const matches = matchDonors(req.body, normalizedDonors);
    return res.json({ success: true, count: matches.length, source: 'database', matches });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to run matching engine' });
  }
});

export default router;
