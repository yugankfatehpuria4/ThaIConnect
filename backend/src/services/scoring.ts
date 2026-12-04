// How donors are ranked for a patient. One algorithm, used by both the donor
// search (/match) and the SOS flow.
//
// score = 0.4 × distance + 0.3 × availability + 0.2 × recency + 0.1 × response rate
//
// Each part is between 0 and 1, so the score is too (1 = best).
import type { IUser } from '../models/User';
import { calculateDistance } from '../utils/haversine';
import type { DonorProfile, ScoreBreakdown } from '../types/matching';

const MAX_DISTANCE_KM = 50; // a donor this far away (or further) gets 0 for distance
const DONATION_INTERVAL_DAYS = 90; // a donor gets full recency marks after this many days

// Used when a donor has never recorded a donation.
const NO_DONATION_DATE = new Date('2024-01-01');

function distanceScore(distanceKm: number): number {
  return Math.max(0, 1 - distanceKm / MAX_DISTANCE_KM);
}

function recencyScore(lastDonation: string | Date): number {
  const donatedAt = new Date(lastDonation);
  if (Number.isNaN(donatedAt.getTime())) return 0.5;
  const daysSince = (Date.now() - donatedAt.getTime()) / (1000 * 60 * 60 * 24);
  return Math.min(daysSince / DONATION_INTERVAL_DAYS, 1);
}

function responseScore(responseRate?: number): number {
  if (typeof responseRate !== 'number' || Number.isNaN(responseRate)) return 0.5;
  return Math.max(0, Math.min(responseRate, 1));
}

const round4 = (n: number) => Number(n.toFixed(4));

export function scoreDonor(donor: DonorProfile, distanceKm: number): { score: number; breakdown: ScoreBreakdown } {
  const breakdown = {
    distanceScore: distanceScore(distanceKm),
    availabilityScore: donor.available ? 1 : 0,
    recencyScore: recencyScore(donor.lastDonation),
    responseScore: responseScore(donor.responseRate),
  };
  const score =
    breakdown.distanceScore * 0.4 +
    breakdown.availabilityScore * 0.3 +
    breakdown.recencyScore * 0.2 +
    breakdown.responseScore * 0.1;

  return {
    score: round4(score),
    breakdown: {
      distanceScore: round4(breakdown.distanceScore),
      availabilityScore: round4(breakdown.availabilityScore),
      recencyScore: round4(breakdown.recencyScore),
      responseScore: round4(breakdown.responseScore),
    },
  };
}

type UserWithLocation = Pick<IUser, 'location'>;
type DonorUser = Pick<IUser, 'name' | 'bloodGroup' | 'location' | 'avail' | 'lastDonated' | 'score'> & { _id?: unknown };

// Ranks a donor straight from the database records (the SOS flow), on a
// 0–100 scale. Unknown locations count as 100 km away.
export function scoreDonorUser(donor: DonorUser, patient: UserWithLocation): number {
  const d = donor.location?.coordinates;
  const p = patient.location?.coordinates;
  const known = Array.isArray(d) && d.length >= 2 && Array.isArray(p) && p.length >= 2;
  // MongoDB stores coordinates as [lng, lat].
  const distanceKm = known ? calculateDistance(p[1], p[0], d[1], d[0]) : 100;

  const profile: DonorProfile = {
    id: String(donor._id ?? ''),
    name: donor.name ?? '',
    bloodGroup: donor.bloodGroup as DonorProfile['bloodGroup'],
    location: { lat: d?.[1] ?? 0, lng: d?.[0] ?? 0 },
    available: donor.avail === 'Available',
    lastDonation: donor.lastDonated ?? NO_DONATION_DATE,
    responseRate: typeof donor.score === 'number' ? Math.max(0, Math.min(donor.score / 100, 1)) : 0.5,
  };
  return Math.round(scoreDonor(profile, distanceKm).score * 100);
}
