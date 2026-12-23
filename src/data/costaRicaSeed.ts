import type { DiscoveryCategory, DistanceUnit, TripStop } from '../types/trip';

/**
 * Starter Costa Rica road-trip outline from Manuel Antonio to La Fortuna.
 * Contains only search queries and user-editable starter note templates—
 * all coordinates, official place names, addresses, ratings, and photos
 * are retrieved live from Google Maps Platform Places API (New).
 */
export const DEFAULT_COSTA_RICA_STOPS: TripStop[] = [
  {
    id: 'stop-manuel-antonio',
    initialQuery: 'Manuel Antonio National Park, Puntarenas, Costa Rica',
    labelFallback: 'Manuel Antonio National Park',
    day: 1,
    plannedStayMinutes: 180,
    bestTimeOfDay: 'Morning',
    notes:
      'Enter right at opening for cooler trails along Punta Catedral and quieter beaches. Book official park tickets in advance and leave single-use plastics in the car.',
  },
  {
    id: 'stop-tarcoles-bridge',
    initialQuery: 'Crocodile Bridge, Tarcoles, Puntarenas, Costa Rica',
    labelFallback: 'Tarcoles Crocodile Bridge',
    day: 1,
    plannedStayMinutes: 35,
    bestTimeOfDay: 'Midday',
    notes:
      'Scenic coastal pull-off along Route 34 overlooking the Tarcoles River sandbanks where large American crocodiles bask. Park at the guarded lot on the north end.',
  },
  {
    id: 'stop-monteverde',
    initialQuery: 'Monteverde Cloud Forest Biological Preserve, Costa Rica',
    labelFallback: 'Monteverde Cloud Forest',
    day: 2,
    plannedStayMinutes: 210,
    bestTimeOfDay: 'Morning',
    notes:
      'Ascend from the Pacific coast into cool cloud-forest mist. Plan time for suspension bridges, hummingbird galleries, and a local coffee tour before dusk.',
  },
  {
    id: 'stop-lake-arenal',
    initialQuery: 'Lake Arenal, Guanacaste, Costa Rica',
    labelFallback: 'Lake Arenal Scenic Drive',
    day: 3,
    plannedStayMinutes: 60,
    bestTimeOfDay: 'Afternoon',
    notes:
      'Winding lakeside road with sweeping panoramas across the reservoir toward Arenal Volcano. Great stretch for a midday bakery stop and viewpoint photos.',
  },
  {
    id: 'stop-la-fortuna',
    initialQuery: 'La Fortuna, Alajuela, Costa Rica',
    labelFallback: 'La Fortuna',
    day: 3,
    plannedStayMinutes: 240,
    bestTimeOfDay: 'Sunset',
    notes:
      'Base beneath Arenal Volcano—wind down in natural geothermal hot springs after the drive and save the following morning for La Fortuna Waterfall and hanging bridges.',
  },
];

/**
 * Curated discovery queries scoped along the Manuel Antonio -> La Fortuna
 * corridor. Executed on demand via Google Maps Platform Places API (New).
 */
export const CORRIDOR_DISCOVERY_CATEGORIES: DiscoveryCategory[] = [
  {
    id: 'waterfalls-springs',
    label: 'Waterfalls & Hot Springs',
    query: 'waterfalls and hot springs between Manuel Antonio and La Fortuna Costa Rica',
    description: 'Cascades, swimming holes, and volcanic thermal pools along the route.',
  },
  {
    id: 'viewpoints-bridges',
    label: 'Miradores & Bridges',
    query: 'scenic viewpoints and hanging bridges between Puntarenas Monteverde and Arenal Costa Rica',
    description: 'Highland overlooks, volcano vistas, and canopy suspension bridges.',
  },
  {
    id: 'parks-wildlife',
    label: 'Wildlife & Parks',
    query: 'national parks and wildlife reserves between Quepos Carara Monteverde and Arenal Costa Rica',
    description: 'Scarlet macaw habitats, cloud forest reserves, and volcano trails.',
  },
  {
    id: 'coffee-sodas',
    label: 'Coffee & Local Sodas',
    query: 'coffee plantations and scenic cafes between Monteverde Tilaran and La Fortuna Costa Rica',
    description: 'Highland coffee farms, artisanal bakeries, and traditional Costa Rican sodas.',
  },
  {
    id: 'pacific-beaches',
    label: 'Pacific Coast Stops',
    query: 'scenic beaches between Manuel Antonio Jaco and Puntarenas Costa Rica',
    description: 'Coastal coves and sunset beaches along Route 34 before turning inland.',
  },
];

/**
 * Broad Costa Rica corridor viewport for biasing Places searches
 * (Manuel Antonio / Central Pacific -> Monteverde -> Lake Arenal -> La Fortuna).
 */
export const COSTA_RICA_CORRIDOR_BOUNDS: google.maps.LatLngBoundsLiteral = {
  south: 9.25,
  west: -85.15,
  north: 10.75,
  east: -83.85,
};

export const COSTA_RICA_DEFAULT_CENTER: google.maps.LatLngLiteral = {
  lat: 9.96,
  lng: -84.55,
};

export function formatDuration(durationMillis: number): string {
  if (!Number.isFinite(durationMillis) || durationMillis <= 0) return '0m';
  const totalMinutes = Math.round(durationMillis / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatStayMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return 'Quick stop';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hr`;
  return `${hrs}h ${mins}m`;
}

export function formatDistance(
  distanceMeters: number,
  unit: DistanceUnit
): string {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) {
    return unit === 'km' ? '0 km' : '0 mi';
  }
  if (unit === 'mi') {
    const miles = distanceMeters / 1609.344;
    return `${miles >= 100 ? miles.toFixed(0) : miles.toFixed(1)} mi`;
  }
  const km = distanceMeters / 1000;
  return `${km >= 100 ? km.toFixed(0) : km.toFixed(1)} km`;
}

/**
 * Inspects an error thrown by Google Maps Platform SDK calls to detect
 * genuine quota exhaustion without false positives on empty results.
 */
export function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  const text =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object'
        ? JSON.stringify(err)
        : String(err);
  const upper = text.toUpperCase();
  return (
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('OVERQUOTAMAPERROR') ||
    upper.includes('QUOTAEXCEEDEDERROR') ||
    upper.includes('429')
  );
}

export function notifyQuotaExceeded(): void {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}
