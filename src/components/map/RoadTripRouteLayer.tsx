import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type {
  LegSummary,
  LivePlaceInfo,
  RoutePreferences,
  RouteSummary,
  TripStop,
} from '../../types/trip';
import { isQuotaError, notifyQuotaExceeded } from '../../data/costaRicaSeed';

interface RoadTripRouteLayerProps {
  stops: TripStop[];
  placeByStopId: Record<string, LivePlaceInfo>;
  preferences: RoutePreferences;
  highlightedLegIndex: number | null;
  fitRouteSignal: number;
  retrySignal: number;
  onRouteComputed: (summary: RouteSummary | null) => void;
  onRouteLoadingChange: (loading: boolean) => void;
  onRouteErrorChange: (error: string | null) => void;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

function extractLatLngPath(
  path: google.maps.LatLngAltitude[] | undefined
): google.maps.LatLngLiteral[] {
  if (!path || path.length === 0) return [];
  const points: google.maps.LatLngLiteral[] = [];
  for (const pt of path) {
    const lat = typeof pt.lat === 'number' ? pt.lat : NaN;
    const lng = typeof pt.lng === 'number' ? pt.lng : NaN;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      points.push({ lat, lng });
    }
  }
  return points;
}

/**
 * Computes and renders the multi-stop driving route via the modern Maps JS SDK
 * `Route.computeRoutes` method (Routes API). Follows strict loop-prevention
 * guardrails: primitive dependency key, shared in-flight request deduplication,
 * ref-stored polylines, and error latching.
 * Doc reference: https://developers.google.com/maps/documentation/javascript/routes?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 */
export function RoadTripRouteLayer({
  stops,
  placeByStopId,
  preferences,
  highlightedLegIndex,
  fitRouteSignal,
  retrySignal,
  onRouteComputed,
  onRouteLoadingChange,
  onRouteErrorChange,
}: RoadTripRouteLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const highlightPolylineRef = useRef<google.maps.Polyline | null>(null);
  const lastViewportRef = useRef<google.maps.LatLngBounds | null>(null);
  const legPathsRef = useRef<google.maps.LatLngLiteral[][]>([]);
  const hasFittedInitialRef = useRef(false);

  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  const stopsRef = useRef(stops);
  const placeByStopIdRef = useRef(placeByStopId);
  const onRouteComputedRef = useRef(onRouteComputed);
  const onLoadingRef = useRef(onRouteLoadingChange);
  const onErrorRef = useRef(onRouteErrorChange);

  useEffect(() => {
    stopsRef.current = stops;
    placeByStopIdRef.current = placeByStopId;
    onRouteComputedRef.current = onRouteComputed;
    onLoadingRef.current = onRouteLoadingChange;
    onErrorRef.current = onRouteErrorChange;
  });

  // Build primitive serialization of resolved stops so object identity changes
  // never cause infinite computeRoutes loops.
  const resolvedPairs = stops
    .map((stop) => {
      const place = placeByStopId[stop.id];
      if (!place) return null;
      return { stop, place };
    })
    .filter(
      (item): item is { stop: TripStop; place: LivePlaceInfo } => item !== null
    );

  const waypointsKey = resolvedPairs
    .map(
      ({ stop, place }) =>
        `${stop.id}@${place.location.lat.toFixed(5)},${place.location.lng.toFixed(5)}`
    )
    .join('->');

  const avoidTolls = preferences.avoidTolls;
  const avoidHighways = preferences.avoidHighways;

  useEffect(() => {
    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const currentResolved = stopsRef.current
      .map((stop) => {
        const place = placeByStopIdRef.current[stop.id];
        return place ? { stop, place } : null;
      })
      .filter(
        (item): item is { stop: TripStop; place: LivePlaceInfo } =>
          item !== null
      );

    if (currentResolved.length < 2) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      legPathsRef.current = [];
      lastViewportRef.current = null;
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteComputedRef.current(null);
      onErrorRef.current(null);
      onLoadingRef.current(false);
      return;
    }

    const requestKey = `${waypointsKey}|tolls:${avoidTolls}|hwys:${avoidHighways}|retry:${retrySignal}`;

    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onLoadingRef.current(false);
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const origin = currentResolved[0].place.location;
      const destination =
        currentResolved[currentResolved.length - 1].place.location;
      const intermediates = currentResolved.slice(1, -1).map(({ place }) => ({
        location: place.location,
      }));

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin,
        destination,
        ...(intermediates.length > 0 ? { intermediates } : {}),
        travelMode: 'DRIVING',
        routeModifiers: {
          avoidTolls,
          avoidHighways,
        },
        fields: [
          'path',
          'distanceMeters',
          'durationMillis',
          'viewport',
          'legs',
          'warnings',
        ],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current(null);
    onLoadingRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        if (!routes || routes.length === 0) {
          onRouteComputedRef.current(null);
          onErrorRef.current(
            'No drivable route found between the selected stops.'
          );
          return;
        }

        const primaryRoute = routes[0];

        // Render main route polyline via native createPolylines()
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0F5C43',
            strokeOpacity: 0.9,
            strokeWeight: 5,
            zIndex: 10,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          lastViewportRef.current = primaryRoute.viewport;
          if (!hasFittedInitialRef.current) {
            hasFittedInitialRef.current = true;
            map.fitBounds(primaryRoute.viewport, {
              top: 56,
              right: 48,
              bottom: 56,
              left: 48,
            });
          }
        }

        const rawLegs = primaryRoute.legs ?? [];
        const latestResolved = stopsRef.current
          .map((stop) => {
            const place = placeByStopIdRef.current[stop.id];
            return place ? { stop, place } : null;
          })
          .filter(
            (item): item is { stop: TripStop; place: LivePlaceInfo } =>
              item !== null
          );

        const legs: LegSummary[] = rawLegs.map((leg, idx) => {
          const fromStopId = latestResolved[idx]?.stop.id ?? `stop-${idx}`;
          const toStopId =
            latestResolved[idx + 1]?.stop.id ?? `stop-${idx + 1}`;
          const legPath = extractLatLngPath(leg.path);
          return {
            index: idx,
            fromStopId,
            toStopId,
            distanceMeters: leg.distanceMeters ?? 0,
            durationMillis: leg.durationMillis ?? leg.staticDurationMillis ?? 0,
            staticDurationMillis: leg.staticDurationMillis ?? 0,
            distanceText: leg.localizedValues?.distance ?? undefined,
            durationText: leg.localizedValues?.duration ?? undefined,
            path: legPath,
          };
        });

        legPathsRef.current = legs.map((l) => l.path);

        const totalDistanceMeters =
          primaryRoute.distanceMeters ??
          legs.reduce((sum, l) => sum + l.distanceMeters, 0);
        const totalDurationMillis =
          primaryRoute.durationMillis ??
          legs.reduce((sum, l) => sum + l.durationMillis, 0);

        onRouteComputedRef.current({
          totalDistanceMeters,
          totalDurationMillis,
          legs,
          warnings: primaryRoute.warnings ?? [],
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);
        onRouteComputedRef.current(null);
        if (isQuotaError(err)) {
          notifyQuotaExceeded();
        }
        console.error('Error computing Costa Rica road-trip route:', err);
        onErrorRef.current(
          err instanceof Error
            ? err.message
            : 'Unable to compute route right now.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, waypointsKey, avoidTolls, avoidHighways, retrySignal]);

  // Highlight hovered/selected leg without recomputing route
  useEffect(() => {
    if (highlightPolylineRef.current) {
      highlightPolylineRef.current.setMap(null);
      highlightPolylineRef.current = null;
    }

    if (
      !map ||
      highlightedLegIndex === null ||
      !legPathsRef.current[highlightedLegIndex] ||
      legPathsRef.current[highlightedLegIndex].length === 0
    ) {
      return;
    }

    const highlightLine = new google.maps.Polyline({
      path: legPathsRef.current[highlightedLegIndex],
      strokeColor: '#D97706',
      strokeOpacity: 1,
      strokeWeight: 7,
      zIndex: 25,
      map,
    });
    highlightPolylineRef.current = highlightLine;

    return () => {
      highlightLine.setMap(null);
      if (highlightPolylineRef.current === highlightLine) {
        highlightPolylineRef.current = null;
      }
    };
  }, [map, highlightedLegIndex]);

  // Refit full route when user clicks "Fit Route" button
  useEffect(() => {
    if (fitRouteSignal === 0 || !map || !lastViewportRef.current) return;
    map.fitBounds(lastViewportRef.current, {
      top: 56,
      right: 48,
      bottom: 56,
      left: 48,
    });
  }, [fitRouteSignal, map]);

  // Clean up polylines on unmount
  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      if (highlightPolylineRef.current) {
        highlightPolylineRef.current.setMap(null);
        highlightPolylineRef.current = null;
      }
    };
  }, []);

  return null;
}
