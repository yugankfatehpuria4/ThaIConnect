import type { DonorCandidate, RiskReason } from './types';

// Date, risk and ranking helpers for the predictions page.
export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function formatDate(date: Date) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatShortDate(date: Date) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function daysBetween(start: Date, end: Date) {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 86400000));
}

export function computeRiskScore(hb: number, platelets: number, ferritin: number) {
  const hbRisk = hb < 8 ? 40 : hb < 9 ? 30 : hb < 10 ? 18 : 8;
  const plateletRisk = platelets < 120 ? 30 : platelets < 170 ? 20 : platelets < 220 ? 12 : 6;
  const ferritinRisk = ferritin >= 1500 ? 30 : ferritin >= 1000 ? 24 : ferritin >= 600 ? 14 : 6;
  return clamp(hbRisk + plateletRisk + ferritinRisk, 0, 100);
}

export function getRiskLevel(score: number) {
  if (score >= 75) return 'HIGH';
  if (score >= 45) return 'MODERATE';
  return 'LOW';
}

export function getRiskColor(score: number) {
  if (score >= 75) return 'text-red';
  if (score >= 45) return 'text-amber';
  return 'text-green';
}

export function getRiskBadge(score: number) {
  if (score >= 75) return 'bg-red-glow text-red';
  if (score >= 45) return 'bg-amber/10 text-amber';
  return 'bg-green-bg text-green';
}

export function buildRiskReasons(hb: number, platelets: number, ferritin: number): RiskReason[] {
  const reasons: RiskReason[] = [];

  if (hb < 9) {
    reasons.push({ label: 'Hemoglobin', value: `Low Hb (${hb.toFixed(1)} g/dL)`, severity: 'high' });
  } else {
    reasons.push({ label: 'Hemoglobin', value: `Hb stable at ${hb.toFixed(1)} g/dL`, severity: 'low' });
  }

  if (ferritin >= 1000) {
    reasons.push({ label: 'Ferritin', value: `High ferritin (${ferritin} ng/mL)`, severity: 'high' });
  } else if (ferritin >= 600) {
    reasons.push({ label: 'Ferritin', value: `Elevated ferritin (${ferritin} ng/mL)`, severity: 'medium' });
  }

  if (platelets < 170) {
    reasons.push({ label: 'Platelets', value: `Platelet count needs review (${platelets}k)`, severity: 'medium' });
  }

  return reasons;
}

export function scoreDonor(candidate: DonorCandidate) {
  const compatibility = candidate.compatibility ?? 70;
  const proximityScore = candidate.distanceKm != null ? clamp(100 - candidate.distanceKm * 10, 0, 100) : 60;
  return Math.round(
    compatibility * 0.45 +
      proximityScore * 0.2 +
      candidate.availability * 0.2 +
      candidate.donationHistory * 0.15,
  );
}

export function relativeDays(iso?: string): string {
  if (!iso) return 'No recent donation';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 'No recent donation';
  const days = Math.max(0, Math.round((Date.now() - then) / (1000 * 60 * 60 * 24)));
  return days === 0 ? 'Donated today' : `${days} days ago`;
}

