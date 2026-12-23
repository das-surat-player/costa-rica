import { useMemo } from 'react';
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  AlertCircle,
  ArrowUpDown,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type {
  DistanceUnit,
  LegSummary,
  LivePlaceInfo,
  RouteSummary,
  TripStop,
} from '../../types/trip';
import {
  formatDistance,
  formatDuration,
  formatStayMinutes,
} from '../../data/costaRicaSeed';
import { PlaceAutocompleteInput } from './PlaceAutocompleteInput';
import { SortableStopCard } from './SortableStopCard';

interface ItineraryPanelProps {
  stops: TripStop[];
  placeByStopId: Record<string, LivePlaceInfo>;
  routeSummary: RouteSummary | null;
  routeLoading: boolean;
  routeError: string | null;
  isResolvingPlaces: boolean;
  selectedStopId: string | null;
  highlightedLegIndex: number | null;
  selectedDayFilter: number | 'all';
  availableDays: number[];
  distanceUnit: DistanceUnit;
  showAddSearch: boolean;
  onToggleAddSearch: (open: boolean) => void;
  onSelectDayFilter: (day: number | 'all') => void;
  onAddDay: () => void;
  onDistanceUnitChange: (unit: DistanceUnit) => void;
  onReorderStops: (activeId: string, overId: string) => void;
  onMoveStop: (index: number, direction: -1 | 1) => void;
  onReverseRoute: () => void;
  onResetTrip: () => void;
  onRetryRoute: () => void;
  onSelectStop: (stopId: string) => void;
  onHoverStop: (stopId: string | null) => void;
  onHighlightLeg: (legIndex: number | null) => void;
  onChangeStopDay: (stopId: string, day: number) => void;
  onOpenStopNote: (stopId: string) => void;
  onRemoveStop: (stopId: string) => void;
  onAddPlace: (
    place: LivePlaceInfo,
    day: number,
    insertBeforeDestination: boolean
  ) => void;
}

export function ItineraryPanel({
  stops,
  placeByStopId,
  routeSummary,
  routeLoading,
  routeError,
  isResolvingPlaces,
  selectedStopId,
  highlightedLegIndex,
  selectedDayFilter,
  availableDays,
  distanceUnit,
  showAddSearch,
  onToggleAddSearch,
  onSelectDayFilter,
  onAddDay,
  onDistanceUnitChange,
  onReorderStops,
  onMoveStop,
  onReverseRoute,
  onResetTrip,
  onRetryRoute,
  onSelectStop,
  onHoverStop,
  onHighlightLeg,
  onChangeStopDay,
  onOpenStopNote,
  onRemoveStop,
  onAddPlace,
}: ItineraryPanelProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const legByFromStopId = useMemo(() => {
    const map: Record<string, LegSummary> = {};
    routeSummary?.legs.forEach((leg) => {
      map[leg.fromStopId] = leg;
    });
    return map;
  }, [routeSummary]);

  const totalStayMinutes = useMemo(
    () => stops.reduce((sum, s) => sum + s.plannedStayMinutes, 0),
    [stops]
  );

  const visibleStops = useMemo(() => {
    if (selectedDayFilter === 'all') return stops;
    return stops.filter((s) => s.day === selectedDayFilter);
  }, [stops, selectedDayFilter]);

  const stopIndexById = useMemo(() => {
    const map: Record<string, number> = {};
    stops.forEach((s, idx) => {
      map[s.id] = idx;
    });
    return map;
  }, [stops]);

  const isDragEnabled = selectedDayFilter === 'all';

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      onReorderStops(String(active.id), String(over.id));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Editorial Trip Header & Key Metrics */}
      <div className="border-b border-[#E4E7E5] pb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#0F5C43]">
              Costa Rica Road Trip
            </p>
            <h1 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-[#141A16]">
              Manuel Antonio to La Fortuna
            </h1>
          </div>
          <div
            role="group"
            aria-label="Distance units"
            className="flex shrink-0 items-center rounded-md border border-[#D4DCD7] bg-[#F1F4F2] p-0.5"
          >
            {(['km', 'mi'] as const).map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => onDistanceUnitChange(unit)}
                className={`rounded px-2 py-0.5 font-mono text-xs font-medium transition-colors ${
                  distanceUnit === unit
                    ? 'bg-white text-[#141A16] shadow-xs'
                    : 'text-[#5A665E] hover:text-[#141A16]'
                }`}
              >
                {unit}
              </button>
            ))}
          </div>
        </div>

        {/* Clean Tabular Summary Strip (No Nested Card Boxes) */}
        <div className="mt-4 grid grid-cols-3 gap-4 border-t border-[#EDF0EE] pt-3.5">
          <div>
            <div className="text-[11px] font-medium text-[#5A665E]">
              Total Drive
            </div>
            <div className="mt-0.5 font-mono text-base font-semibold text-[#141A16] tabular-nums">
              {routeLoading
                ? '...'
                : routeSummary
                  ? formatDuration(routeSummary.totalDurationMillis)
                  : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-[#5A665E]">
              Distance
            </div>
            <div className="mt-0.5 font-mono text-base font-semibold text-[#141A16] tabular-nums">
              {routeLoading
                ? '...'
                : routeSummary
                  ? formatDistance(
                      routeSummary.totalDistanceMeters,
                      distanceUnit
                    )
                  : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-[#5A665E]">
              Stop Time
            </div>
            <div className="mt-0.5 font-mono text-base font-semibold text-[#141A16] tabular-nums">
              {formatStayMinutes(totalStayMinutes)}
            </div>
          </div>
        </div>
      </div>

      {/* Add Stop Search Panel */}
      {showAddSearch && (
        <PlaceAutocompleteInput
          availableDays={availableDays}
          defaultDay={
            selectedDayFilter === 'all'
              ? availableDays[Math.min(1, availableDays.length - 1)] ?? 1
              : selectedDayFilter
          }
          autoFocus
          onAddPlace={(place, day, insertBeforeLast) => {
            onAddPlace(place, day, insertBeforeLast);
            onToggleAddSearch(false);
          }}
          onClose={() => onToggleAddSearch(false)}
        />
      )}

      {/* Day Filter Tabs + Route Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EEF2EF] p-1">
          <button
            type="button"
            onClick={() => onSelectDayFilter('all')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedDayFilter === 'all'
                ? 'bg-white text-[#141A16] shadow-xs'
                : 'text-[#4A554E] hover:text-[#141A16]'
            }`}
          >
            All Days
          </button>
          {availableDays.map((dayNum) => (
            <button
              key={dayNum}
              type="button"
              onClick={() => onSelectDayFilter(dayNum)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedDayFilter === dayNum
                  ? 'bg-white text-[#141A16] shadow-xs'
                  : 'text-[#4A554E] hover:text-[#141A16]'
              }`}
            >
              Day {dayNum}
            </button>
          ))}
          <button
            type="button"
            onClick={onAddDay}
            title="Add another travel day"
            className="inline-flex items-center gap-0.5 rounded-md px-2 py-1 text-xs font-medium text-[#0F5C43] transition-colors hover:bg-white/70 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Day
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReverseRoute}
            title="Reverse stop order"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#4A554E] transition-colors hover:bg-[#EEF2EF] hover:text-[#141A16] whitespace-nowrap"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            Reverse
          </button>
          <button
            type="button"
            onClick={onResetTrip}
            title="Restore default Manuel Antonio to La Fortuna stops"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#4A554E] transition-colors hover:bg-[#EEF2EF] hover:text-[#141A16] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Route Error Alert */}
      {routeError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-[#F5D0A9] bg-[#FFF8F0] px-3.5 py-2.5 text-xs text-[#9A3412]"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{routeError}</span>
          </div>
          <button
            type="button"
            onClick={onRetryRoute}
            className="shrink-0 font-semibold underline hover:text-[#7C2D12]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Drag Hint */}
      <div className="flex items-center justify-between text-xs text-[#5A665E]">
        <span>
          {isDragEnabled
            ? 'Drag stops by their handle to reorder the route and recalculate drive legs.'
            : `Showing Day ${selectedDayFilter} stops. Switch to All Days to drag and reorder.`}
        </span>
        {isResolvingPlaces && (
          <span className="font-mono text-[11px] text-[#0F5C43]">
            Syncing places...
          </span>
        )}
      </div>

      {/* Draggable Stops List */}
      {visibleStops.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CBD5CE] bg-white px-5 py-8 text-center">
          <p className="text-sm font-medium text-[#141A16]">
            No stops assigned to Day {selectedDayFilter} yet
          </p>
          <p className="mt-1 text-xs text-[#5A665E]">
            Reassign an existing stop to Day {selectedDayFilter} or add a new scenic stop along the route.
          </p>
          <button
            type="button"
            onClick={() => onToggleAddSearch(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0F5C43] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B4734]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Stop to Day {selectedDayFilter}
          </button>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={visibleStops.map((s) => s.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="flex flex-col">
              {visibleStops.map((stop) => {
                const fullIndex = stopIndexById[stop.id] ?? 0;
                const outgoingLeg = legByFromStopId[stop.id];
                const isLegHighlighted =
                  outgoingLeg != null &&
                  highlightedLegIndex === outgoingLeg.index;

                return (
                  <SortableStopCard
                    key={stop.id}
                    stop={stop}
                    place={placeByStopId[stop.id]}
                    index={fullIndex}
                    totalStops={stops.length}
                    availableDays={availableDays}
                    outgoingLeg={outgoingLeg}
                    distanceUnit={distanceUnit}
                    isSelected={selectedStopId === stop.id}
                    isDragEnabled={isDragEnabled}
                    isLegHighlighted={isLegHighlighted}
                    onSelect={() => onSelectStop(stop.id)}
                    onHoverChange={(hovered) =>
                      onHoverStop(hovered ? stop.id : null)
                    }
                    onLegHoverChange={(hovered) => {
                      if (!outgoingLeg) return;
                      onHighlightLeg(hovered ? outgoingLeg.index : null);
                    }}
                    onChangeDay={(day) => onChangeStopDay(stop.id, day)}
                    onMoveUp={() => onMoveStop(fullIndex, -1)}
                    onMoveDown={() => onMoveStop(fullIndex, 1)}
                    onOpenNote={() => onOpenStopNote(stop.id)}
                    onRemove={() => onRemoveStop(stop.id)}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}
