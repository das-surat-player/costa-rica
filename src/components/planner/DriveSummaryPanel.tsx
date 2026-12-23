import { useMemo, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Loader2,
  Route,
  Sparkles,
} from 'lucide-react';
import type {
  DistanceUnit,
  LivePlaceInfo,
  RoutePreferences,
  RouteSummary,
  TripStop,
} from '../../types/trip';
import {
  formatDistance,
  formatDuration,
  formatStayMinutes,
  isQuotaError,
  notifyQuotaExceeded,
} from '../../data/costaRicaSeed';

interface DriveSummaryPanelProps {
  stops: TripStop[];
  placeByStopId: Record<string, LivePlaceInfo>;
  routeSummary: RouteSummary | null;
  routeLoading: boolean;
  routePreferences: RoutePreferences;
  availableDays: number[];
  distanceUnit: DistanceUnit;
  highlightedLegIndex: number | null;
  onPreferencesChange: (prefs: RoutePreferences) => void;
  onHighlightLeg: (legIndex: number | null) => void;
  onApplyOptimizedOrder: (intermediateIndices: number[]) => void;
}

export function DriveSummaryPanel({
  stops,
  placeByStopId,
  routeSummary,
  routeLoading,
  routePreferences,
  availableDays,
  distanceUnit,
  highlightedLegIndex,
  onPreferencesChange,
  onHighlightLeg,
  onApplyOptimizedOrder,
}: DriveSummaryPanelProps) {
  const routesLib = useMapsLibrary('routes');
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizeMessage, setOptimizeMessage] = useState<string | null>(null);

  const stopNameById = useMemo(() => {
    const map: Record<string, string> = {};
    stops.forEach((s) => {
      map[s.id] = placeByStopId[s.id]?.displayName || s.labelFallback;
    });
    return map;
  }, [stops, placeByStopId]);

  const stopDayById = useMemo(() => {
    const map: Record<string, number> = {};
    stops.forEach((s) => {
      map[s.id] = s.day;
    });
    return map;
  }, [stops]);

  const legsWithCumulative = useMemo(() => {
    let cumulativeMillis = 0;
    let cumulativeMeters = 0;
    return (routeSummary?.legs ?? []).map((leg) => {
      cumulativeMillis += leg.durationMillis;
      cumulativeMeters += leg.distanceMeters;
      return {
        ...leg,
        cumulativeMillis,
        cumulativeMeters,
      };
    });
  }, [routeSummary]);

  const dayTotals = useMemo(() => {
    return availableDays
      .map((dayNum) => {
        const dayStops = stops.filter((s) => s.day === dayNum);
        const stayMinutes = dayStops.reduce(
          (sum, s) => sum + s.plannedStayMinutes,
          0
        );
        let driveMillis = 0;
        let driveMeters = 0;
        routeSummary?.legs.forEach((leg) => {
          if (stopDayById[leg.fromStopId] === dayNum) {
            driveMillis += leg.durationMillis;
            driveMeters += leg.distanceMeters;
          }
        });
        return {
          dayNum,
          stopCount: dayStops.length,
          stayMinutes,
          driveMillis,
          driveMeters,
        };
      })
      .filter((d) => d.stopCount > 0);
  }, [availableDays, stops, routeSummary, stopDayById]);

  const canOptimize = stops.length >= 4 && stops.every((s) => Boolean(placeByStopId[s.id]));

  const handleOptimizeStops = async () => {
    if (!routesLib || !canOptimize || isOptimizing) return;
    setIsOptimizing(true);
    setOptimizeMessage(null);

    try {
      const origin = placeByStopId[stops[0].id].location;
      const destination = placeByStopId[stops[stops.length - 1].id].location;
      const intermediates = stops.slice(1, -1).map((s) => ({
        location: placeByStopId[s.id].location,
      }));

      const { routes } = await routesLib.Route.computeRoutes({
        origin,
        destination,
        intermediates,
        travelMode: 'DRIVING',
        optimizeWaypointOrder: true,
        routeModifiers: {
          avoidTolls: routePreferences.avoidTolls,
          avoidHighways: routePreferences.avoidHighways,
        },
        fields: ['optimizedIntermediateWaypointIndices'],
      });

      const optimized =
        routes?.[0]?.optimizedIntermediateWaypointIndices ?? undefined;

      if (!optimized || optimized.length === 0) {
        setOptimizeMessage('Current stop sequence is already optimal.');
        return;
      }

      const alreadySame = optimized.every((val, idx) => val === idx);
      if (alreadySame) {
        setOptimizeMessage('Stops are already in the fastest driving order.');
      } else {
        onApplyOptimizedOrder(optimized);
        setOptimizeMessage('Reordered intermediate stops for the fastest drive.');
      }
    } catch (err: unknown) {
      if (isQuotaError(err)) {
        notifyQuotaExceeded();
      }
      console.error('Waypoint optimization failed:', err);
      setOptimizeMessage('Unable to optimize stop order right now.');
    } finally {
      setIsOptimizing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[#E4E7E5] pb-4">
        <p className="text-xs font-medium text-[#0F5C43]">
          Routes API Telemetry
        </p>
        <h2 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-[#141A16]">
          Drive-Time Leg Summaries
        </h2>
        <p className="mt-1 text-xs text-[#5A665E]">
          Hover or click any driving leg below to highlight that exact stretch on the map.
        </p>
      </div>

      {/* Route Modifiers & Waypoint Optimization */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#E4E7E5] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#141A16]">
            <label className="flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={routePreferences.avoidTolls}
                onChange={(e) =>
                  onPreferencesChange({
                    ...routePreferences,
                    avoidTolls: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded border-[#B8C4BC] accent-[#0F5C43]"
              />
              <span>Avoid toll roads</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={routePreferences.avoidHighways}
                onChange={(e) =>
                  onPreferencesChange({
                    ...routePreferences,
                    avoidHighways: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded border-[#B8C4BC] accent-[#0F5C43]"
              />
              <span>Avoid highways</span>
            </label>
          </div>

          <button
            type="button"
            disabled={!canOptimize || isOptimizing}
            onClick={() => void handleOptimizeStops()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#0F5C43]/30 bg-[#F4F9F6] px-3 py-1.5 text-xs font-semibold text-[#0F5C43] transition-colors hover:bg-[#E6F2ED] disabled:opacity-45 whitespace-nowrap"
          >
            {isOptimizing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Optimize Middle Stops
          </button>
        </div>

        {optimizeMessage && (
          <p className="text-xs font-medium text-[#0F5C43]">
            {optimizeMessage}
          </p>
        )}
      </div>

      {/* Leg-by-Leg Table */}
      <section className="flex flex-col gap-2.5">
        <h3 className="text-sm font-semibold text-[#141A16]">
          Segment Breakdown
        </h3>

        {routeLoading ? (
          <div className="rounded-lg border border-[#E4E7E5] bg-white px-4 py-8 text-center text-xs text-[#5A665E]">
            Computing live driving legs...
          </div>
        ) : legsWithCumulative.length === 0 ? (
          <div className="rounded-lg border border-[#E4E7E5] bg-white px-4 py-8 text-center text-xs text-[#5A665E]">
            <Route className="mx-auto mb-2 h-5 w-5 text-[#6B776F]" />
            Add at least two stops to inspect drive-time legs.
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-[#E4E7E5] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7E5] bg-[#F8F9F8] text-[11px] font-semibold text-[#5A665E]">
                  <th className="px-3.5 py-2.5">Leg</th>
                  <th className="px-3 py-2.5 text-right">Drive</th>
                  <th className="px-3 py-2.5 text-right">Dist</th>
                  <th className="px-3.5 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF0EE]">
                {legsWithCumulative.map((leg) => {
                  const isHighlighted = highlightedLegIndex === leg.index;
                  const fromName = stopNameById[leg.fromStopId] || 'Origin';
                  const toName = stopNameById[leg.toStopId] || 'Destination';
                  return (
                    <tr
                      key={`${leg.fromStopId}-${leg.toStopId}`}
                      onMouseEnter={() => onHighlightLeg(leg.index)}
                      onMouseLeave={() => onHighlightLeg(null)}
                      onClick={() =>
                        onHighlightLeg(isHighlighted ? null : leg.index)
                      }
                      className={`cursor-pointer transition-colors ${
                        isHighlighted
                          ? 'bg-[#FEF3C7]/60'
                          : 'hover:bg-[#F8F9F8]'
                      }`}
                    >
                      <td className="px-3.5 py-2.5">
                        <div className="font-mono text-[11px] text-[#5A665E]">
                          Leg {leg.index + 1} · Day{' '}
                          {stopDayById[leg.fromStopId] ?? 1}
                        </div>
                        <div className="mt-0.5 font-medium text-[#141A16]">
                          {fromName}{' '}
                          <span className="text-[#8B978F]" aria-hidden="true">
                            →
                          </span>{' '}
                          {toName}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#141A16] tabular-nums whitespace-nowrap">
                        {formatDuration(leg.durationMillis)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[#4A554E] tabular-nums whitespace-nowrap">
                        {formatDistance(leg.distanceMeters, distanceUnit)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-[#5A665E] tabular-nums whitespace-nowrap">
                        {formatDuration(leg.cumulativeMillis)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {routeSummary && (
                <tfoot>
                  <tr className="border-t border-[#D4DCD7] bg-[#F4F9F6] font-semibold text-[#141A16]">
                    <td className="px-3.5 py-2.5">Full Route</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatDuration(routeSummary.totalDurationMillis)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatDistance(
                        routeSummary.totalDistanceMeters,
                        distanceUnit
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-[#0F5C43] tabular-nums whitespace-nowrap">
                      {stops.length} stops
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </section>

      {/* Per-Day Driving vs Exploring Totals */}
      {dayTotals.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold text-[#141A16]">
            Daily Pacing Overview
          </h3>
          <div className="overflow-hidden rounded-lg border border-[#E4E7E5] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7E5] bg-[#F8F9F8] text-[11px] font-semibold text-[#5A665E]">
                  <th className="px-3.5 py-2.5">Day</th>
                  <th className="px-3 py-2.5 text-right">Stops</th>
                  <th className="px-3 py-2.5 text-right">Driving</th>
                  <th className="px-3.5 py-2.5 text-right">Exploring</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF0EE]">
                {dayTotals.map((day) => (
                  <tr key={day.dayNum}>
                    <td className="px-3.5 py-2.5 font-semibold text-[#141A16]">
                      Day {day.dayNum}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-[#4A554E] tabular-nums">
                      {day.stopCount}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-[#141A16] tabular-nums whitespace-nowrap">
                      {day.driveMillis > 0
                        ? `${formatDuration(day.driveMillis)} (${formatDistance(day.driveMeters, distanceUnit)})`
                        : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-[#4A554E] tabular-nums whitespace-nowrap">
                      {formatStayMinutes(day.stayMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Live Route Advisories / Warnings */}
      {routeSummary && routeSummary.warnings.length > 0 && (
        <section className="rounded-lg border border-[#F5D0A9] bg-[#FFF8F0] p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#9A3412]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Route Advisories
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-[#7C2D12]">
            {routeSummary.warnings.map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
