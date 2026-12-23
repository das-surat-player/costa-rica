import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { arrayMove } from '@dnd-kit/sortable';
import { Map as MapIcon, Plus, Route as RouteIcon } from 'lucide-react';
import type {
  ActiveTab,
  DistanceUnit,
  LivePlaceInfo,
  RoutePreferences,
  RouteSummary,
  TripStop,
} from './types/trip';
import { DEFAULT_COSTA_RICA_STOPS } from './data/costaRicaSeed';
import { usePlaceResolver } from './hooks/usePlaceResolver';
import { TripMapCanvas } from './components/map/TripMapCanvas';
import { ItineraryPanel } from './components/planner/ItineraryPanel';
import { DayNotesPanel } from './components/planner/DayNotesPanel';
import { ScenicDiscoveryPanel } from './components/planner/ScenicDiscoveryPanel';
import { DriveSummaryPanel } from './components/planner/DriveSummaryPanel';

const STORAGE_KEY_STOPS = 'ruta-pura-vida-stops-v1';
const STORAGE_KEY_DAYS = 'ruta-pura-vida-daycount-v1';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

function loadPersistedStops(): TripStop[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_STOPS);
    if (!raw) return DEFAULT_COSTA_RICA_STOPS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_COSTA_RICA_STOPS;
    }
    return parsed;
  } catch {
    return DEFAULT_COSTA_RICA_STOPS;
  }
}

function loadPersistedDayCount(stops: TripStop[]): number {
  const maxStopDay = stops.reduce((max, s) => Math.max(max, s.day), 3);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_DAYS);
    const parsed = raw ? Number(raw) : maxStopDay;
    return Number.isFinite(parsed) && parsed >= maxStopDay
      ? parsed
      : maxStopDay;
  } catch {
    return maxStopDay;
  }
}

function RoadTripWorkspace() {
  const [stops, setStops] = useState<TripStop[]>(() => loadPersistedStops());
  const [dayCount, setDayCount] = useState<number>(() =>
    loadPersistedDayCount(loadPersistedStops())
  );
  const [placeByStopId, setPlaceByStopId] = useState<
    Record<string, LivePlaceInfo>
  >({});
  const [discoverySpots, setDiscoverySpots] = useState<LivePlaceInfo[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('itinerary');
  const [mobileView, setMobileView] = useState<'panel' | 'map'>('panel');
  const [showAddSearch, setShowAddSearch] = useState(false);
  const [selectedDayFilter, setSelectedDayFilter] = useState<number | 'all'>(
    'all'
  );
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>('km');
  const [routePreferences, setRoutePreferences] = useState<RoutePreferences>({
    avoidTolls: false,
    avoidHighways: false,
  });

  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [hoveredStopId, setHoveredStopId] = useState<string | null>(null);
  const [highlightedLegIndex, setHighlightedLegIndex] = useState<number | null>(
    null
  );
  const [focusRequest, setFocusRequest] = useState<{
    stopId: string;
    seq: number;
  } | null>(null);
  const [focusedNoteStopId, setFocusedNoteStopId] = useState<string | null>(
    null
  );

  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [retryRouteSignal, setRetryRouteSignal] = useState(0);

  // Persist user-owned itinerary structure (placeId + user notes/days/order only)
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_STOPS, JSON.stringify(stops));
      window.localStorage.setItem(STORAGE_KEY_DAYS, String(dayCount));
    } catch {
      // Ignore storage write errors in restricted browsing modes
    }
  }, [stops, dayCount]);

  const handlePlacesResolved = useCallback(
    (
      updates: Record<string, LivePlaceInfo>,
      placeIdBindings: Record<string, string>
    ) => {
      setPlaceByStopId((prev) => ({ ...prev, ...updates }));
      setStops((prev) =>
        prev.map((stop) => {
          const boundPlaceId = placeIdBindings[stop.id];
          if (boundPlaceId && stop.placeId !== boundPlaceId) {
            return { ...stop, placeId: boundPlaceId };
          }
          return stop;
        })
      );
    },
    []
  );

  const { isResolving: isResolvingPlaces } = usePlaceResolver(
    stops,
    placeByStopId,
    handlePlacesResolved
  );

  const availableDays = useMemo(() => {
    const maxStopDay = stops.reduce((m, s) => Math.max(m, s.day), 1);
    const total = Math.max(dayCount, maxStopDay);
    return Array.from({ length: total }, (_, i) => i + 1);
  }, [dayCount, stops]);

  const existingPlaceIds = useMemo(() => {
    const lookup: Record<string, boolean> = {};
    Object.values(placeByStopId).forEach((p) => {
      lookup[p.placeId] = true;
    });
    return lookup;
  }, [placeByStopId]);

  const focusStopOnMap = useCallback((stopId: string) => {
    setSelectedStopId(stopId);
    setFocusRequest((prev) => ({ stopId, seq: (prev?.seq ?? 0) + 1 }));
    setMobileView('map');
  }, []);

  const handleSelectStopFromList = useCallback((stopId: string) => {
    setSelectedStopId(stopId);
    setFocusRequest((prev) => ({ stopId, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleOpenStopNote = useCallback((stopId: string) => {
    setFocusedNoteStopId(stopId);
    setActiveTab('notes');
    setMobileView('panel');
  }, []);

  const handleReorderStops = useCallback((activeId: string, overId: string) => {
    setStops((prev) => {
      const oldIndex = prev.findIndex((s) => s.id === activeId);
      const newIndex = prev.findIndex((s) => s.id === overId);
      if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
    setHighlightedLegIndex(null);
  }, []);

  const handleMoveStop = useCallback((index: number, direction: -1 | 1) => {
    setStops((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      return arrayMove(prev, index, target);
    });
    setHighlightedLegIndex(null);
  }, []);

  const handleReverseRoute = useCallback(() => {
    setStops((prev) => [...prev].reverse());
    setHighlightedLegIndex(null);
  }, []);

  const handleResetTrip = useCallback(() => {
    setStops(DEFAULT_COSTA_RICA_STOPS);
    setDayCount(3);
    setSelectedDayFilter('all');
    setSelectedStopId(null);
    setHighlightedLegIndex(null);
    setDiscoverySpots([]);
    setRoutePreferences({ avoidTolls: false, avoidHighways: false });
  }, []);

  const handleUpdateStop = useCallback(
    (stopId: string, patch: Partial<TripStop>) => {
      setStops((prev) =>
        prev.map((s) => (s.id === stopId ? { ...s, ...patch } : s))
      );
    },
    []
  );

  const handleRemoveStop = useCallback((stopId: string) => {
    setStops((prev) => {
      if (prev.length <= 2) return prev;
      return prev.filter((s) => s.id !== stopId);
    });
    setSelectedStopId((prev) => (prev === stopId ? null : prev));
    setHighlightedLegIndex(null);
  }, []);

  const handleAddPlace = useCallback(
    (
      place: LivePlaceInfo,
      day: number,
      insertBeforeDestination: boolean
    ) => {
      const newId = `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newStop: TripStop = {
        id: newId,
        placeId: place.placeId,
        labelFallback: place.displayName,
        day,
        plannedStayMinutes: 60,
        bestTimeOfDay: 'Flexible',
        notes: '',
      };

      setPlaceByStopId((prev) => ({ ...prev, [newId]: place }));
      setStops((prev) => {
        if (insertBeforeDestination && prev.length >= 2) {
          return [...prev.slice(0, -1), newStop, prev[prev.length - 1]];
        }
        return [...prev, newStop];
      });
      setSelectedStopId(newId);
      setFocusRequest((prev) => ({ stopId: newId, seq: (prev?.seq ?? 0) + 1 }));
    },
    []
  );

  const handleAddDiscoverySpot = useCallback(
    (place: LivePlaceInfo, day?: number) => {
      const assignedDay =
        day ?? (selectedDayFilter === 'all' ? Math.min(2, dayCount) : selectedDayFilter);
      handleAddPlace(place, assignedDay, true);
    },
    [handleAddPlace, selectedDayFilter, dayCount]
  );

  const handleApplyOptimizedOrder = useCallback(
    (intermediateIndices: number[]) => {
      setStops((prev) => {
        if (prev.length < 4) return prev;
        const first = prev[0];
        const last = prev[prev.length - 1];
        const middles = prev.slice(1, -1);
        if (intermediateIndices.length !== middles.length) return prev;
        const reorderedMiddles = intermediateIndices.map((idx) => middles[idx]);
        return [first, ...reorderedMiddles, last];
      });
    },
    []
  );

  const handleHeaderAddStop = () => {
    setActiveTab('itinerary');
    setMobileView('panel');
    setShowAddSearch(true);
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#E4E7E5] bg-white px-5 md:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <span className="font-display text-lg font-semibold tracking-tight text-[#141A16] whitespace-nowrap shrink-0">
          Ruta Pura Vida
        </span>

        {/* Zone 2: 4 Concise Single-Line Navigation Links */}
        <nav
          aria-label="Trip views"
          className="hidden items-center gap-6 md:flex"
        >
          {(
            [
              { id: 'itinerary', label: 'Itinerary' },
              { id: 'notes', label: 'Day Notes' },
              { id: 'discover', label: 'Scenic Spots' },
              { id: 'summary', label: 'Drive Summary' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#0F5C43]'
                    : 'text-[#4A554E] hover:text-[#141A16]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#0F5C43]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleHeaderAddStop}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C43] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B4734] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Stop
          </button>
        </div>
      </header>

      {/* Mobile Navigation & Map/List Switcher */}
      <div className="flex items-center justify-between gap-2 border-b border-[#E4E7E5] bg-white px-4 py-2 md:hidden">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'itinerary', label: 'Itinerary' },
              { id: 'notes', label: 'Notes' },
              { id: 'discover', label: 'Spots' },
              { id: 'summary', label: 'Legs' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setMobileView('panel');
              }}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === tab.id && mobileView === 'panel'
                  ? 'bg-[#0F5C43] text-white'
                  : 'text-[#4A554E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setMobileView((v) => (v === 'map' ? 'panel' : 'map'))
          }
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#D4DCD7] bg-[#F8F9F8] px-2.5 py-1.5 text-xs font-medium text-[#141A16] whitespace-nowrap"
        >
          {mobileView === 'map' ? (
            <>
              <RouteIcon className="h-3.5 w-3.5 text-[#0F5C43]" />
              Planner
            </>
          ) : (
            <>
              <MapIcon className="h-3.5 w-3.5 text-[#0F5C43]" />
              Map
            </>
          )}
        </button>
      </div>

      {/* Main Split Workspace: Left Itinerary / Notes / Discovery + Right Full-Height Interactive Map */}
      <main className="flex min-h-0 flex-1 overflow-hidden">
        <aside
          className={`${
            mobileView === 'panel' ? 'flex' : 'hidden'
          } panel-scroll w-full flex-col overflow-y-auto border-r border-[#E4E7E5] bg-[#F8F9F8] p-5 md:flex md:w-[460px] lg:w-[500px] xl:w-[540px] shrink-0`}
        >
          {activeTab === 'itinerary' && (
            <ItineraryPanel
              stops={stops}
              placeByStopId={placeByStopId}
              routeSummary={routeSummary}
              routeLoading={routeLoading}
              routeError={routeError}
              isResolvingPlaces={isResolvingPlaces}
              selectedStopId={selectedStopId}
              highlightedLegIndex={highlightedLegIndex}
              selectedDayFilter={selectedDayFilter}
              availableDays={availableDays}
              distanceUnit={distanceUnit}
              showAddSearch={showAddSearch}
              onToggleAddSearch={setShowAddSearch}
              onSelectDayFilter={setSelectedDayFilter}
              onAddDay={() => setDayCount((c) => c + 1)}
              onDistanceUnitChange={setDistanceUnit}
              onReorderStops={handleReorderStops}
              onMoveStop={handleMoveStop}
              onReverseRoute={handleReverseRoute}
              onResetTrip={handleResetTrip}
              onRetryRoute={() => setRetryRouteSignal((n) => n + 1)}
              onSelectStop={handleSelectStopFromList}
              onHoverStop={setHoveredStopId}
              onHighlightLeg={setHighlightedLegIndex}
              onChangeStopDay={(stopId, day) =>
                handleUpdateStop(stopId, { day })
              }
              onOpenStopNote={handleOpenStopNote}
              onRemoveStop={handleRemoveStop}
              onAddPlace={handleAddPlace}
            />
          )}

          {activeTab === 'notes' && (
            <DayNotesPanel
              stops={stops}
              placeByStopId={placeByStopId}
              routeSummary={routeSummary}
              availableDays={availableDays}
              distanceUnit={distanceUnit}
              focusedNoteStopId={focusedNoteStopId}
              onUpdateStop={handleUpdateStop}
              onSelectStopOnMap={focusStopOnMap}
              onAddDay={() => setDayCount((c) => c + 1)}
            />
          )}

          {activeTab === 'discover' && (
            <ScenicDiscoveryPanel
              existingPlaceIds={existingPlaceIds}
              availableDays={availableDays}
              discoverySpots={discoverySpots}
              onDiscoverySpotsChange={setDiscoverySpots}
              onAddSpot={handleAddDiscoverySpot}
            />
          )}

          {activeTab === 'summary' && (
            <DriveSummaryPanel
              stops={stops}
              placeByStopId={placeByStopId}
              routeSummary={routeSummary}
              routeLoading={routeLoading}
              routePreferences={routePreferences}
              availableDays={availableDays}
              distanceUnit={distanceUnit}
              highlightedLegIndex={highlightedLegIndex}
              onPreferencesChange={setRoutePreferences}
              onHighlightLeg={setHighlightedLegIndex}
              onApplyOptimizedOrder={handleApplyOptimizedOrder}
            />
          )}
        </aside>

        {/* Explicit Full-Height Map Container (CF2 compliance) */}
        <section
          aria-label="Interactive Costa Rica road-trip map"
          className={`${
            mobileView === 'map' ? 'block' : 'hidden'
          } relative h-full min-h-[360px] flex-1 md:block`}
        >
          <TripMapCanvas
            stops={stops}
            placeByStopId={placeByStopId}
            discoverySpots={discoverySpots}
            selectedStopId={selectedStopId}
            hoveredStopId={hoveredStopId}
            highlightedLegIndex={highlightedLegIndex}
            focusRequest={focusRequest}
            routeSummary={routeSummary}
            routeLoading={routeLoading}
            routePreferences={routePreferences}
            distanceUnit={distanceUnit}
            retryRouteSignal={retryRouteSignal}
            onSelectStop={setSelectedStopId}
            onEditStopNote={handleOpenStopNote}
            onAddDiscoverySpot={(place) => handleAddDiscoverySpot(place)}
            onRouteComputed={setRouteSummary}
            onRouteLoadingChange={setRouteLoading}
            onRouteErrorChange={setRouteError}
          />
        </section>
      </main>
    </div>
  );
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuota);
    };
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F8F9F8]">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {!MAPS_API_KEY ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-lg border border-[#E4E7E5] bg-white p-6 text-center">
            <h1 className="font-display text-xl font-semibold text-[#141A16]">
              Google Maps API Key Not Configured
            </h1>
            <p className="mt-2 text-sm text-[#5A665E]">
              Enable Google Maps Platform in AI Studio settings to provision{' '}
              <code className="font-mono text-xs">
                VITE_GOOGLE_MAPS_API_KEY
              </code>{' '}
              and load the interactive Costa Rica route map.
            </p>
          </div>
        </div>
      ) : (
        <APIProvider
          apiKey={MAPS_API_KEY}
          libraries={['places', 'routes', 'marker']}
          language="en"
          region="CR"
        >
          <RoadTripWorkspace />
        </APIProvider>
      )}
    </div>
  );
}
