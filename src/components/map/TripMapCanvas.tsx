import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  InfoWindow,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  ExternalLink,
  Maximize2,
  Plus,
  Star,
} from 'lucide-react';
import type {
  DistanceUnit,
  LivePlaceInfo,
  MapTypeMode,
  RoutePreferences,
  RouteSummary,
  TripStop,
} from '../../types/trip';
import {
  COSTA_RICA_DEFAULT_CENTER,
  formatDistance,
  formatDuration,
} from '../../data/costaRicaSeed';
import { AdvancedMarkerWithRef } from './AdvancedMarkerWithRef';
import { RoadTripRouteLayer } from './RoadTripRouteLayer';

interface TripMapCanvasProps {
  stops: TripStop[];
  placeByStopId: Record<string, LivePlaceInfo>;
  discoverySpots: LivePlaceInfo[];
  selectedStopId: string | null;
  hoveredStopId: string | null;
  highlightedLegIndex: number | null;
  focusRequest: { stopId: string; seq: number } | null;
  routeSummary: RouteSummary | null;
  routeLoading: boolean;
  routePreferences: RoutePreferences;
  distanceUnit: DistanceUnit;
  retryRouteSignal: number;
  onSelectStop: (stopId: string | null) => void;
  onEditStopNote: (stopId: string) => void;
  onAddDiscoverySpot: (place: LivePlaceInfo) => void;
  onRouteComputed: (summary: RouteSummary | null) => void;
  onRouteLoadingChange: (loading: boolean) => void;
  onRouteErrorChange: (error: string | null) => void;
}

const Z_INDEX_SELECTED = 1000;
const Z_INDEX_HOVER = 999;

function MapFocusController({
  focusRequest,
  placeByStopId,
}: {
  focusRequest: { stopId: string; seq: number } | null;
  placeByStopId: Record<string, LivePlaceInfo>;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map || !focusRequest) return;
    const place = placeByStopId[focusRequest.stopId];
    if (!place) return;
    map.panTo(place.location);
    const currentZoom = map.getZoom() ?? 8;
    if (currentZoom < 11) {
      map.setZoom(11);
    }
  }, [map, focusRequest, placeByStopId]);

  return null;
}

export function TripMapCanvas({
  stops,
  placeByStopId,
  discoverySpots,
  selectedStopId,
  hoveredStopId,
  highlightedLegIndex,
  focusRequest,
  routeSummary,
  routeLoading,
  routePreferences,
  distanceUnit,
  retryRouteSignal,
  onSelectStop,
  onEditStopNote,
  onAddDiscoverySpot,
  onRouteComputed,
  onRouteLoadingChange,
  onRouteErrorChange,
}: TripMapCanvasProps) {
  const [mapType, setMapType] = useState<MapTypeMode>('terrain');
  const [fitRouteSignal, setFitRouteSignal] = useState(0);
  const [anchorMarker, setAnchorMarker] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [selectedDiscovery, setSelectedDiscovery] =
    useState<LivePlaceInfo | null>(null);
  const [discoveryAnchor, setDiscoveryAnchor] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

  const stopEntries = useMemo(() => {
    return stops
      .map((stop, idx) => {
        const place = placeByStopId[stop.id];
        if (!place) return null;
        return {
          stop,
          place,
          orderIndex: idx,
          isFirst: idx === 0,
          isLast: idx === stops.length - 1,
        };
      })
      .filter(
        (
          item
        ): item is {
          stop: TripStop;
          place: LivePlaceInfo;
          orderIndex: number;
          isFirst: boolean;
          isLast: boolean;
        } => item !== null
      );
  }, [stops, placeByStopId]);

  // Latitude-sorted base z-index so southern markers naturally layer in front
  const baseZIndexById = useMemo(() => {
    const sorted = [...stopEntries].sort(
      (a, b) => b.place.location.lat - a.place.location.lat
    );
    const lookup: Record<string, number> = {};
    sorted.forEach((entry, idx) => {
      lookup[entry.stop.id] = 20 + idx;
    });
    return lookup;
  }, [stopEntries]);

  const existingPlaceIds = useMemo(() => {
    const lookup: Record<string, boolean> = {};
    Object.values(placeByStopId).forEach((p) => {
      lookup[p.placeId] = true;
    });
    return lookup;
  }, [placeByStopId]);

  const visibleDiscoverySpots = useMemo(
    () => discoverySpots.filter((spot) => !existingPlaceIds[spot.placeId]),
    [discoverySpots, existingPlaceIds]
  );

  const selectedEntry = useMemo(
    () => stopEntries.find((e) => e.stop.id === selectedStopId) ?? null,
    [stopEntries, selectedStopId]
  );

  const handleStopMarkerClick = useCallback(
    (stopId: string, marker: google.maps.marker.AdvancedMarkerElement) => {
      setSelectedDiscovery(null);
      setDiscoveryAnchor(null);
      setAnchorMarker(marker);
      onSelectStop(stopId);
    },
    [onSelectStop]
  );

  const handleDiscoveryMarkerClick = useCallback(
    (place: LivePlaceInfo, marker: google.maps.marker.AdvancedMarkerElement) => {
      onSelectStop(null);
      setAnchorMarker(null);
      setSelectedDiscovery(place);
      setDiscoveryAnchor(marker);
    },
    [onSelectStop]
  );

  return (
    <div className="relative h-full w-full bg-[#EAEFEA]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={COSTA_RICA_DEFAULT_CENTER}
        defaultZoom={8}
        mapTypeId={mapType}
        gestureHandling="greedy"
        mapTypeControl={false}
        fullscreenControl={false}
        streetViewControl={true}
        zoomControl={true}
        className="h-full w-full"
        onClick={() => {
          onSelectStop(null);
          setAnchorMarker(null);
          setSelectedDiscovery(null);
          setDiscoveryAnchor(null);
        }}
      >
        <MapFocusController
          focusRequest={focusRequest}
          placeByStopId={placeByStopId}
        />

        <RoadTripRouteLayer
          stops={stops}
          placeByStopId={placeByStopId}
          preferences={routePreferences}
          highlightedLegIndex={highlightedLegIndex}
          fitRouteSignal={fitRouteSignal}
          retrySignal={retryRouteSignal}
          onRouteComputed={onRouteComputed}
          onRouteLoadingChange={onRouteLoadingChange}
          onRouteErrorChange={onRouteErrorChange}
        />

        {/* Numbered Itinerary Stop Markers */}
        {stopEntries.map(({ stop, place, orderIndex, isFirst, isLast }) => {
          const isSelected = selectedStopId === stop.id;
          const isHovered = hoveredStopId === stop.id;
          let zIndex = baseZIndexById[stop.id] ?? 20;
          if (isHovered) zIndex = Z_INDEX_HOVER;
          if (isSelected) zIndex = Z_INDEX_SELECTED;

          const pinBg = isFirst
            ? 'bg-[#0F5C43] text-white border-white'
            : isLast
              ? 'bg-[#141A16] text-white border-white'
              : 'bg-white text-[#141A16] border-[#0F5C43]';

          return (
            <AdvancedMarkerWithRef
              key={stop.id}
              position={place.location}
              title={`${orderIndex + 1}. ${place.displayName}`}
              zIndex={zIndex}
              onMarkerClick={(marker) => handleStopMarkerClick(stop.id, marker)}
            >
              <div
                className={`group flex items-center gap-1.5 transition-transform duration-150 ${
                  isSelected || isHovered ? 'scale-110' : 'hover:scale-105'
                }`}
              >
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full border-2 font-mono text-xs font-semibold shadow-md ${pinBg} ${
                    isSelected ? 'ring-4 ring-[#0F5C43]/25' : ''
                  }`}
                >
                  {orderIndex + 1}
                </div>
                {(isSelected || isHovered || isFirst || isLast) && (
                  <div className="max-w-[168px] truncate rounded-md border border-[#141A16]/12 bg-white/95 px-2 py-1 text-xs font-semibold text-[#141A16] shadow-sm backdrop-blur-sm">
                    {place.displayName}
                  </div>
                )}
              </div>
            </AdvancedMarkerWithRef>
          );
        })}

        {/* Scenic Discovery Preview Markers */}
        {visibleDiscoverySpots.map((spot) => (
          <AdvancedMarkerWithRef
            key={`disc-${spot.placeId}`}
            position={spot.location}
            title={spot.displayName}
            zIndex={selectedDiscovery?.placeId === spot.placeId ? 950 : 12}
            onMarkerClick={(marker) => handleDiscoveryMarkerClick(spot, marker)}
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#B45309] text-white shadow-md transition-transform duration-150 hover:scale-110">
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            </div>
          </AdvancedMarkerWithRef>
        ))}

        {/* Anchored InfoWindow for Selected Itinerary Stop */}
        {selectedEntry && anchorMarker && (
          <InfoWindow
            anchor={anchorMarker}
            pixelOffset={[0, -6]}
            onCloseClick={() => {
              onSelectStop(null);
              setAnchorMarker(null);
            }}
          >
            <div className="max-w-[260px] p-1 font-sans text-[#141A16]">
              {selectedEntry.place.photoURI && (
                <div className="mb-2.5 overflow-hidden rounded-md bg-[#EAEFEA]">
                  <img
                    src={selectedEntry.place.photoURI}
                    alt={selectedEntry.place.displayName}
                    referrerPolicy="no-referrer"
                    className="h-28 w-full object-cover"
                  />
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5A665E]">
                <span className="font-mono">Stop {selectedEntry.orderIndex + 1}</span>
                <span aria-hidden="true">·</span>
                <span>Day {selectedEntry.stop.day}</span>
                {selectedEntry.place.rating != null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5 font-mono text-[#141A16]">
                      <Star className="h-3 w-3 fill-[#B45309] text-[#B45309]" />
                      {selectedEntry.place.rating.toFixed(1)}
                    </span>
                  </>
                )}
              </div>
              <h3 className="mt-1 font-display text-sm font-semibold text-[#141A16]">
                {selectedEntry.place.displayName}
              </h3>
              {selectedEntry.place.formattedAddress && (
                <p className="mt-0.5 text-xs text-[#5A665E]">
                  {selectedEntry.place.formattedAddress}
                </p>
              )}
              {selectedEntry.stop.notes && (
                <p className="mt-2 line-clamp-3 border-t border-[#E4E7E5] pt-2 text-xs leading-relaxed text-[#2C352F]">
                  {selectedEntry.stop.notes}
                </p>
              )}
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E4E7E5] pt-2">
                <button
                  type="button"
                  onClick={() => onEditStopNote(selectedEntry.stop.id)}
                  className="text-xs font-semibold text-[#0F5C43] hover:text-[#0B4734] whitespace-nowrap"
                >
                  Open Day Note
                </button>
                {selectedEntry.place.googleMapsURI && (
                  <a
                    href={selectedEntry.place.googleMapsURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5A665E] hover:text-[#141A16] whitespace-nowrap"
                  >
                    Google Maps
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </InfoWindow>
        )}

        {/* Anchored InfoWindow for Discovered Scenic Spot */}
        {selectedDiscovery && discoveryAnchor && (
          <InfoWindow
            anchor={discoveryAnchor}
            pixelOffset={[0, -4]}
            onCloseClick={() => {
              setSelectedDiscovery(null);
              setDiscoveryAnchor(null);
            }}
          >
            <div className="max-w-[250px] p-1 font-sans text-[#141A16]">
              {selectedDiscovery.photoURI && (
                <div className="mb-2 overflow-hidden rounded-md bg-[#EAEFEA]">
                  <img
                    src={selectedDiscovery.photoURI}
                    alt={selectedDiscovery.displayName}
                    referrerPolicy="no-referrer"
                    className="h-24 w-full object-cover"
                  />
                </div>
              )}
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5A665E]">
                <span>{selectedDiscovery.primaryTypeDisplayName || 'Scenic spot'}</span>
                {selectedDiscovery.rating != null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5 font-mono text-[#141A16]">
                      <Star className="h-3 w-3 fill-[#B45309] text-[#B45309]" />
                      {selectedDiscovery.rating.toFixed(1)}
                    </span>
                  </>
                )}
              </div>
              <h3 className="mt-1 font-display text-sm font-semibold text-[#141A16]">
                {selectedDiscovery.displayName}
              </h3>
              {selectedDiscovery.formattedAddress && (
                <p className="mt-0.5 text-xs text-[#5A665E]">
                  {selectedDiscovery.formattedAddress}
                </p>
              )}
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E4E7E5] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onAddDiscoverySpot(selectedDiscovery);
                    setSelectedDiscovery(null);
                    setDiscoveryAnchor(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-[#0F5C43] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0B4734] whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add to Route
                </button>
                {selectedDiscovery.googleMapsURI && (
                  <a
                    href={selectedDiscovery.googleMapsURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#5A665E] hover:text-[#141A16] whitespace-nowrap"
                  >
                    Maps
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>

      {/* Top-left floating route summary strip over map */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-[#141A16]/12 bg-white/95 px-3.5 py-2 shadow-sm backdrop-blur-sm">
          <Compass className="h-4 w-4 shrink-0 text-[#0F5C43]" />
          {routeLoading ? (
            <span className="text-xs font-medium text-[#5A665E]">
              Calculating Costa Rica route...
            </span>
          ) : routeSummary ? (
            <div className="flex items-center gap-2.5 text-xs">
              <span className="font-mono font-semibold text-[#141A16] tabular-nums">
                {formatDuration(routeSummary.totalDurationMillis)}
              </span>
              <span className="text-[#9BA69F]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono font-medium text-[#4A554E] tabular-nums">
                {formatDistance(routeSummary.totalDistanceMeters, distanceUnit)}
              </span>
              <span className="text-[#9BA69F]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#5A665E] tabular-nums">
                {stops.length} stops
              </span>
            </div>
          ) : (
            <span className="text-xs text-[#5A665E]">
              {stops.length} stops planned
            </span>
          )}
        </div>

        {/* Map layer switcher & Fit Route */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div
            role="group"
            aria-label="Map layer style"
            className="flex items-center rounded-lg border border-[#141A16]/12 bg-white/95 p-0.5 shadow-sm backdrop-blur-sm"
          >
            {(
              [
                { id: 'terrain', label: 'Terrain' },
                { id: 'roadmap', label: 'Road' },
                { id: 'hybrid', label: 'Satellite' },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setMapType(option.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  mapType === option.id
                    ? 'bg-[#0F5C43] text-white'
                    : 'text-[#4A554E] hover:text-[#141A16]'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFitRouteSignal((n) => n + 1)}
            title="Fit entire route in view"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#141A16]/12 bg-white/95 px-3 py-1.5 text-xs font-medium text-[#141A16] shadow-sm backdrop-blur-sm transition-colors hover:bg-[#F1F4F2] whitespace-nowrap shrink-0"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#0F5C43]" />
            Fit Route
          </button>
        </div>
      </div>
    </div>
  );
}
