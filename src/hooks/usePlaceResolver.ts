import { useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import type { LivePlaceInfo, TripStop } from '../types/trip';
import {
  COSTA_RICA_CORRIDOR_BOUNDS,
  isQuotaError,
  notifyQuotaExceeded,
} from '../data/costaRicaSeed';

const PLACE_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'rating',
  'userRatingCount',
  'primaryTypeDisplayName',
  'editorialSummary',
  'googleMapsURI',
  'photos',
];

export function extractLivePlaceInfo(
  place: google.maps.places.Place
): LivePlaceInfo | null {
  const loc = place.location;
  if (!loc) return null;

  const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
  const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  let photoURI: string | undefined;
  try {
    const firstPhoto = place.photos?.[0];
    if (firstPhoto && typeof firstPhoto.getURI === 'function') {
      photoURI = firstPhoto.getURI({ maxWidth: 640, maxHeight: 400 });
    }
  } catch {
    photoURI = undefined;
  }

  return {
    placeId: place.id,
    displayName: place.displayName || 'Unnamed stop',
    formattedAddress: place.formattedAddress || '',
    location: { lat, lng },
    rating: typeof place.rating === 'number' ? place.rating : undefined,
    userRatingCount:
      typeof place.userRatingCount === 'number'
        ? place.userRatingCount
        : undefined,
    primaryTypeDisplayName: place.primaryTypeDisplayName || undefined,
    editorialSummary: place.editorialSummary || undefined,
    googleMapsURI: place.googleMapsURI || undefined,
    photoURI,
  };
}

interface UsePlaceResolverResult {
  isResolving: boolean;
  resolveError: string | null;
}

/**
 * Resolves live Google Maps Platform Places API (New) data for any itinerary
 * stops missing live place details (e.g. initial starter stops or reloaded
 * saved placeIds). Strictly deduplicated across React StrictMode remounts and
 * latched on failure to prevent infinite request loops.
 */
export function usePlaceResolver(
  stops: TripStop[],
  placeByStopId: Record<string, LivePlaceInfo>,
  onPlacesResolved: (
    updates: Record<string, LivePlaceInfo>,
    placeIdBindings: Record<string, string>
  ) => void
): UsePlaceResolverResult {
  const placesLib = useMapsLibrary('places');

  const [isResolving, setIsResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);

  const stopsRef = useRef(stops);
  const onResolvedRef = useRef(onPlacesResolved);
  const attemptedStopKeysRef = useRef<Record<string, boolean>>({});
  const inFlightKeyRef = useRef<string | null>(null);

  useEffect(() => {
    stopsRef.current = stops;
    onResolvedRef.current = onPlacesResolved;
  });

  // Compute primitive signature of only the unresolved stops so reordering
  // or editing notes never triggers Places API re-fetches.
  const unresolvedSignature = stops
    .filter((s) => !placeByStopId[s.id])
    .map((s) => `${s.id}:${s.placeId ?? ''}:${s.initialQuery ?? ''}`)
    .join('|');

  useEffect(() => {
    if (!placesLib || !unresolvedSignature) {
      setIsResolving(false);
      return;
    }

    const pendingStops = stopsRef.current.filter((stop) => {
      const key = `${stop.id}:${stop.placeId ?? ''}:${stop.initialQuery ?? ''}`;
      return (
        !placeByStopId[stop.id] &&
        !attemptedStopKeysRef.current[key] &&
        Boolean(stop.placeId || stop.initialQuery)
      );
    });

    if (pendingStops.length === 0) {
      setIsResolving(false);
      return;
    }

    const batchKey = pendingStops
      .map((s) => `${s.id}:${s.placeId ?? s.initialQuery ?? ''}`)
      .join('|');

    if (inFlightKeyRef.current === batchKey) {
      return;
    }

    // Mark keys as attempted upfront so StrictMode remounts never fire duplicate
    // Places API requests for the same stop.
    pendingStops.forEach((stop) => {
      const key = `${stop.id}:${stop.placeId ?? ''}:${stop.initialQuery ?? ''}`;
      attemptedStopKeysRef.current[key] = true;
    });

    inFlightKeyRef.current = batchKey;
    setIsResolving(true);
    setResolveError(null);

    const resolveBatch = async () => {
      const resolvedMap: Record<string, LivePlaceInfo> = {};
      const placeIdBindings: Record<string, string> = {};
      let encounteredError: string | null = null;

      await Promise.all(
        pendingStops.map(async (stop) => {
          try {
            if (stop.placeId) {
              const place = new placesLib.Place({
                id: stop.placeId,
                requestedLanguage: 'en',
                requestedRegion: 'cr',
              });
              await place.fetchFields({ fields: PLACE_FIELDS });
              const info = extractLivePlaceInfo(place);
              if (info) {
                resolvedMap[stop.id] = info;
                placeIdBindings[stop.id] = info.placeId;
              }
            } else if (stop.initialQuery) {
              const { places } = await placesLib.Place.searchByText({
                textQuery: stop.initialQuery,
                fields: PLACE_FIELDS,
                maxResultCount: 1,
                locationBias: COSTA_RICA_CORRIDOR_BOUNDS,
                language: 'en',
                region: 'cr',
              });
              const match = places?.[0];
              if (match) {
                const info = extractLivePlaceInfo(match);
                if (info) {
                  resolvedMap[stop.id] = info;
                  placeIdBindings[stop.id] = info.placeId;
                }
              }
            }
          } catch (err: unknown) {
            if (isQuotaError(err)) {
              notifyQuotaExceeded();
            }
            console.error(`Failed to resolve place for ${stop.labelFallback}:`, err);
            encounteredError =
              err instanceof Error
                ? err.message
                : 'Unable to load some stop details from Google Maps.';
          }
        })
      );

      if (inFlightKeyRef.current === batchKey) {
        inFlightKeyRef.current = null;
      }

      if (Object.keys(resolvedMap).length > 0) {
        onResolvedRef.current(resolvedMap, placeIdBindings);
      }

      if (encounteredError && Object.keys(resolvedMap).length === 0) {
        setResolveError(encounteredError);
      }
      setIsResolving(false);
    };

    void resolveBatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesLib, unresolvedSignature]);

  return { isResolving, resolveError };
}
