export type BestTimeOfDay =
  | 'Morning'
  | 'Midday'
  | 'Afternoon'
  | 'Sunset'
  | 'Flexible';

/**
 * User-owned itinerary stop metadata persisted in localStorage.
 * Notice: No Google Maps Platform place details (ratings, addresses, coordinates,
 * editorial summaries) are cached here—those are always resolved live from
 * Google Maps Platform Places API (New).
 */
export interface TripStop {
  id: string;
  placeId?: string;
  initialQuery?: string;
  labelFallback: string;
  day: number;
  plannedStayMinutes: number;
  bestTimeOfDay: BestTimeOfDay;
  notes: string;
}

/**
 * Live place details fetched directly from Google Maps Platform Places API (New)
 * for the active session.
 */
export interface LivePlaceInfo {
  placeId: string;
  displayName: string;
  formattedAddress: string;
  location: google.maps.LatLngLiteral;
  rating?: number;
  userRatingCount?: number;
  primaryTypeDisplayName?: string;
  editorialSummary?: string;
  googleMapsURI?: string;
  photoURI?: string;
}

export interface LegSummary {
  index: number;
  fromStopId: string;
  toStopId: string;
  distanceMeters: number;
  durationMillis: number;
  staticDurationMillis: number;
  distanceText?: string;
  durationText?: string;
  path: google.maps.LatLngLiteral[];
}

export interface RouteSummary {
  totalDistanceMeters: number;
  totalDurationMillis: number;
  legs: LegSummary[];
  warnings: string[];
  optimizedIntermediateOrder?: number[];
}

export interface RoutePreferences {
  avoidTolls: boolean;
  avoidHighways: boolean;
}

export type ActiveTab = 'itinerary' | 'notes' | 'discover' | 'summary';
export type DistanceUnit = 'km' | 'mi';
export type MapTypeMode = 'roadmap' | 'terrain' | 'hybrid';

export interface DiscoveryCategory {
  id: string;
  label: string;
  query: string;
  description: string;
}
