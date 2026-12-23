import { useEffect, useMemo, useRef } from 'react';
import {
  Clock,
  ExternalLink,
  MapPin,
  Plus,
  Star,
} from 'lucide-react';
import type {
  BestTimeOfDay,
  DistanceUnit,
  LivePlaceInfo,
  RouteSummary,
  TripStop,
} from '../../types/trip';
import {
  formatDistance,
  formatDuration,
  formatStayMinutes,
} from '../../data/costaRicaSeed';

interface DayNotesPanelProps {
  stops: TripStop[];
  placeByStopId: Record<string, LivePlaceInfo>;
  routeSummary: RouteSummary | null;
  availableDays: number[];
  distanceUnit: DistanceUnit;
  focusedNoteStopId: string | null;
  onUpdateStop: (stopId: string, patch: Partial<TripStop>) => void;
  onSelectStopOnMap: (stopId: string) => void;
  onAddDay: () => void;
}

const BEST_TIME_OPTIONS: BestTimeOfDay[] = [
  'Morning',
  'Midday',
  'Afternoon',
  'Sunset',
  'Flexible',
];

const STAY_DURATION_OPTIONS = [
  { minutes: 20, label: '20 min' },
  { minutes: 35, label: '35 min' },
  { minutes: 60, label: '1 hr' },
  { minutes: 90, label: '1.5 hr' },
  { minutes: 120, label: '2 hr' },
  { minutes: 180, label: '3 hr' },
  { minutes: 210, label: '3.5 hr' },
  { minutes: 240, label: '4 hr' },
];

export function DayNotesPanel({
  stops,
  placeByStopId,
  routeSummary,
  availableDays,
  distanceUnit,
  focusedNoteStopId,
  onUpdateStop,
  onSelectStopOnMap,
  onAddDay,
}: DayNotesPanelProps) {
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    if (!focusedNoteStopId) return;
    const el = textareaRefs.current[focusedNoteStopId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
  }, [focusedNoteStopId]);

  const stopOrderMap = useMemo(() => {
    const map: Record<string, number> = {};
    stops.forEach((s, idx) => {
      map[s.id] = idx + 1;
    });
    return map;
  }, [stops]);

  const groupedByDay = useMemo(() => {
    return availableDays.map((dayNum) => {
      const dayStops = stops.filter((s) => s.day === dayNum);
      const dayStopIds: Record<string, boolean> = {};
      dayStops.forEach((s) => {
        dayStopIds[s.id] = true;
      });

      let dayDriveMillis = 0;
      let dayDriveMeters = 0;
      routeSummary?.legs.forEach((leg) => {
        if (dayStopIds[leg.fromStopId]) {
          dayDriveMillis += leg.durationMillis;
          dayDriveMeters += leg.distanceMeters;
        }
      });

      const dayStayMinutes = dayStops.reduce(
        (sum, s) => sum + s.plannedStayMinutes,
        0
      );

      return {
        dayNum,
        stops: dayStops,
        dayDriveMillis,
        dayDriveMeters,
        dayStayMinutes,
      };
    });
  }, [availableDays, stops, routeSummary]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-3 border-b border-[#E4E7E5] pb-4">
        <div>
          <p className="text-xs font-medium text-[#0F5C43]">
            Field Journal
          </p>
          <h2 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-[#141A16]">
            Day-by-Day Scenic Notes
          </h2>
          <p className="mt-1 text-xs text-[#5A665E]">
            Capture trail timings, parking tips, road notes, and restaurant reminders for each leg. Saved automatically in your browser.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddDay}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D4DCD7] bg-white px-3 py-1.5 text-xs font-medium text-[#141A16] transition-colors hover:bg-[#F1F4F2] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5 text-[#0F5C43]" />
          Add Day
        </button>
      </div>

      {groupedByDay.map(
        ({
          dayNum,
          stops: dayStops,
          dayDriveMillis,
          dayDriveMeters,
          dayStayMinutes,
        }) => (
          <section key={dayNum} className="flex flex-col gap-3.5">
            {/* Day Divider Header */}
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E4E7E5] pb-2">
              <h3 className="font-display text-lg font-semibold text-[#141A16]">
                Day {dayNum}
              </h3>
              <div className="flex items-center gap-2 text-xs text-[#5A665E] tabular-nums">
                <span>
                  {dayStops.length} {dayStops.length === 1 ? 'stop' : 'stops'}
                </span>
                {dayDriveMillis > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[#141A16]">
                      {formatDuration(dayDriveMillis)} drive (
                      {formatDistance(dayDriveMeters, distanceUnit)})
                    </span>
                  </>
                )}
                {dayStayMinutes > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatStayMinutes(dayStayMinutes)} exploring</span>
                  </>
                )}
              </div>
            </div>

            {dayStops.length === 0 ? (
              <p className="py-2 text-xs text-[#6B776F]">
                No stops scheduled for Day {dayNum}. Assign any stop from the Itinerary tab or below.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {dayStops.map((stop) => {
                  const place = placeByStopId[stop.id];
                  const stopNumber = stopOrderMap[stop.id] ?? 1;

                  return (
                    <article
                      key={stop.id}
                      className="overflow-hidden rounded-lg border border-[#E4E7E5] bg-white"
                    >
                      {place?.photoURI && (
                        <div className="relative h-36 w-full bg-[#E8EEEA]">
                          <img
                            src={place.photoURI}
                            alt={place.displayName}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                          <div className="absolute right-3 bottom-2.5 left-3 flex items-end justify-between gap-2 text-white">
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-white/85">
                                <span className="font-mono">
                                  Stop {stopNumber}
                                </span>
                                {place.primaryTypeDisplayName && (
                                  <>
                                    <span className="mx-1.5" aria-hidden="true">
                                      ·
                                    </span>
                                    <span>{place.primaryTypeDisplayName}</span>
                                  </>
                                )}
                              </div>
                              <h4 className="truncate font-display text-base font-semibold">
                                {place.displayName}
                              </h4>
                            </div>
                            {place.rating != null && (
                              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-medium text-white tabular-nums">
                                <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                                {place.rating.toFixed(1)}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="p-4">
                        {!place?.photoURI && (
                          <div className="mb-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5A665E]">
                              <span className="font-mono font-semibold text-[#0F5C43]">
                                Stop {stopNumber}
                              </span>
                              {place?.primaryTypeDisplayName && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{place.primaryTypeDisplayName}</span>
                                </>
                              )}
                              {place?.rating != null && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-0.5 font-mono text-[#141A16]">
                                    <Star className="h-3 w-3 fill-[#B45309] text-[#B45309]" />
                                    {place.rating.toFixed(1)}
                                  </span>
                                </>
                              )}
                            </div>
                            <h4 className="mt-0.5 font-display text-base font-semibold text-[#141A16]">
                              {place?.displayName || stop.labelFallback}
                            </h4>
                          </div>
                        )}

                        {place?.formattedAddress && (
                          <p className="text-xs text-[#5A665E]">
                            {place.formattedAddress}
                          </p>
                        )}

                        {place?.editorialSummary && (
                          <p className="mt-2 text-xs leading-relaxed text-[#4A554E] italic">
                            {place.editorialSummary}
                          </p>
                        )}

                        {/* Timing & Day Controls */}
                        <div className="mt-3.5 flex flex-wrap items-center gap-3 border-t border-[#EDF0EE] pt-3 text-xs">
                          <label className="flex items-center gap-1.5 text-[#5A665E]">
                            <span>Day</span>
                            <select
                              value={stop.day}
                              onChange={(e) =>
                                onUpdateStop(stop.id, {
                                  day: Number(e.target.value),
                                })
                              }
                              className="rounded-md border border-[#D4DCD7] bg-[#F8F9F8] px-2 py-1 text-xs font-medium text-[#141A16] focus:border-[#0F5C43] focus:outline-none"
                            >
                              {availableDays.map((d) => (
                                <option key={d} value={d}>
                                  Day {d}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="flex items-center gap-1.5 text-[#5A665E]">
                            <span>Window</span>
                            <select
                              value={stop.bestTimeOfDay}
                              onChange={(e) =>
                                onUpdateStop(stop.id, {
                                  bestTimeOfDay: e.target
                                    .value as BestTimeOfDay,
                                })
                              }
                              className="rounded-md border border-[#D4DCD7] bg-[#F8F9F8] px-2 py-1 text-xs font-medium text-[#141A16] focus:border-[#0F5C43] focus:outline-none"
                            >
                              {BEST_TIME_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="flex items-center gap-1.5 text-[#5A665E]">
                            <Clock className="h-3.5 w-3.5 text-[#6B776F]" />
                            <select
                              value={stop.plannedStayMinutes}
                              onChange={(e) =>
                                onUpdateStop(stop.id, {
                                  plannedStayMinutes: Number(e.target.value),
                                })
                              }
                              className="rounded-md border border-[#D4DCD7] bg-[#F8F9F8] px-2 py-1 font-mono text-xs font-medium text-[#141A16] focus:border-[#0F5C43] focus:outline-none"
                            >
                              {STAY_DURATION_OPTIONS.map((opt) => (
                                <option key={opt.minutes} value={opt.minutes}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        {/* Personal Scenic Stop Notes */}
                        <div className="mt-3">
                          <label
                            htmlFor={`note-${stop.id}`}
                            className="block text-[11px] font-medium text-[#5A665E]"
                          >
                            Scenic stop notes &amp; tips
                          </label>
                          <textarea
                            id={`note-${stop.id}`}
                            ref={(node) => {
                              textareaRefs.current[stop.id] = node;
                            }}
                            rows={3}
                            value={stop.notes}
                            onChange={(e) =>
                              onUpdateStop(stop.id, { notes: e.target.value })
                            }
                            placeholder="Add trail timing, parking advice, coffee spots, or viewpoints to catch here..."
                            className="mt-1.5 w-full resize-y rounded-lg border border-[#D4DCD7] bg-[#F8F9F8] px-3 py-2 text-sm leading-relaxed text-[#141A16] placeholder:text-[#7A877E] focus:border-[#0F5C43] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/15"
                          />
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectStopOnMap(stop.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F5C43] hover:text-[#0B4734] whitespace-nowrap"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            Focus on Map
                          </button>

                          {place?.googleMapsURI && (
                            <a
                              href={place.googleMapsURI}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#5A665E] hover:text-[#141A16] whitespace-nowrap"
                            >
                              Open in Google Maps
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )
      )}
    </div>
  );
}
