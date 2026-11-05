function toRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates great-circle distance between two geographic coordinates using the Haversine formula.
 * @returns Distance in kilometers
 */
export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const earthRadiusKm = 6371;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

/**
 * Estimates emergency road transit reach-out time in minutes based on distance.
 */
export function estimateTransitTimeMinutes(distanceKm: number): number {
  if (distanceKm <= 2) return Math.max(4, Math.round(distanceKm * 3.5));
  if (distanceKm <= 8) return Math.round(7 + (distanceKm - 2) * 2.2);
  if (distanceKm <= 20) return Math.round(20 + (distanceKm - 8) * 1.8);
  return Math.round(42 + (distanceKm - 20) * 1.4);
}
