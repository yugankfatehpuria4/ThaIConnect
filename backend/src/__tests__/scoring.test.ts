import { scoreDonor, scoreDonorUser } from '../services/scoring';

// Pins the donor ranking formula:
// 0.4 × distance + 0.3 × availability + 0.2 × recency + 0.1 × response rate.

const DAY = 24 * 60 * 60 * 1000;
const donor = (over: Record<string, unknown> = {}) => ({
  id: 'd1',
  name: 'Donor',
  bloodGroup: 'O+' as const,
  location: { lat: 0, lng: 0 },
  available: true,
  lastDonation: new Date(Date.now() - 200 * DAY),
  responseRate: 1,
  ...over,
});

it('a perfect donor next door scores 1', () => {
  expect(scoreDonor(donor(), 0).score).toBe(1);
});

it('distance counts 40%: 25 km of the 50 km range loses 0.2', () => {
  expect(scoreDonor(donor(), 25).score).toBe(0.8);
  expect(scoreDonor(donor(), 80).breakdown.distanceScore).toBe(0);
});

it('an unavailable donor loses the 30% availability part', () => {
  expect(scoreDonor(donor({ available: false }), 0).score).toBe(0.7);
});

it('recency grows to full marks 90 days after the last donation', () => {
  expect(scoreDonor(donor({ lastDonation: new Date(Date.now() - 45 * DAY) }), 0).breakdown.recencyScore).toBeCloseTo(0.5, 2);
});

it('a missing response rate counts as 50%', () => {
  expect(scoreDonor(donor({ responseRate: undefined }), 0).breakdown.responseScore).toBe(0.5);
});

it('scoreDonorUser works from database records on a 0-100 scale', () => {
  const here = { type: 'Point', coordinates: [75.78, 26.91] };
  const dbDonor = { _id: 'x', name: 'D', bloodGroup: 'O+', location: here, avail: 'Available' as const, lastDonated: new Date(Date.now() - 200 * DAY), score: 100 };
  expect(scoreDonorUser(dbDonor, { location: here })).toBe(100);
  // Unknown location counts as 100 km away: no distance points.
  expect(scoreDonorUser({ ...dbDonor, location: undefined }, { location: here })).toBe(60);
});
