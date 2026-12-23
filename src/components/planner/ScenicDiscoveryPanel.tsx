import { type FormEvent, useCallback, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  Check,
  Compass,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import type { LivePlaceInfo } from '../../types/trip';
import {
  CORRIDOR_DISCOVERY_CATEGORIES,
  COSTA_RICA_CORRIDOR_BOUNDS,
  isQuotaError,
  notifyQuotaExceeded,
} from '../../data/costaRicaSeed';
import { extractLivePlaceInfo } from '../../hooks/usePlaceResolver';

interface ScenicDiscoveryPanelProps {
  existingPlaceIds: Record<string, boolean>;
  availableDays: number[];
  discoverySpots: LivePlaceInfo[];
  onDiscoverySpotsChange: (spots: LivePlaceInfo[]) => void;
  onAddSpot: (place: LivePlaceInfo, day: number) => void;
}

const DISCOVERY_FIELDS = [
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

export function ScenicDiscoveryPanel({
  existingPlaceIds,
  availableDays,
  discoverySpots,
  onDiscoverySpotsChange,
  onAddSpot,
}: ScenicDiscoveryPanelProps) {
  const placesLib = useMapsLibrary('places');

  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [customQuery, setCustomQuery] = useState('');
  const [targetDay, setTargetDay] = useState<number>(
    availableDays.length >= 2 ? availableDays[1] : 1
  );
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastQueryLabel, setLastQueryLabel] = useState<string | null>(null);

  // Cache results per search query for the current session so switching categories
  // does not burn duplicate Places API requests.
  const sessionCacheRef = useRef<Record<string, LivePlaceInfo[]>>({});

  const runCorridorSearch = useCallback(
    async (textQuery: string, label: string, categoryId: string | null) => {
      if (!placesLib || !textQuery.trim()) return;

      const cacheKey = textQuery.trim().toLowerCase();
      setActiveCategoryId(categoryId);
      setLastQueryLabel(label);
      setError(null);

      if (sessionCacheRef.current[cacheKey]) {
        onDiscoverySpotsChange(sessionCacheRef.current[cacheKey]);
        return;
      }

      setIsSearching(true);
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: textQuery.trim(),
          fields: DISCOVERY_FIELDS,
          maxResultCount: 8,
          locationBias: COSTA_RICA_CORRIDOR_BOUNDS,
          language: 'en',
          region: 'cr',
        });

        const parsed: LivePlaceInfo[] = [];
        for (const place of places ?? []) {
          const info = extractLivePlaceInfo(place);
          if (info) parsed.push(info);
        }

        sessionCacheRef.current[cacheKey] = parsed;
        onDiscoverySpotsChange(parsed);
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          notifyQuotaExceeded();
        }
        console.error('Scenic corridor search failed:', err);
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch scenic places along the corridor.'
        );
      } finally {
        setIsSearching(false);
      }
    },
    [placesLib, onDiscoverySpotsChange]
  );

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = customQuery.trim();
    if (!cleaned) return;
    const scoped = cleaned.toLowerCase().includes('costa rica')
      ? cleaned
      : `${cleaned} between Manuel Antonio and La Fortuna Costa Rica`;
    void runCorridorSearch(scoped, cleaned, null);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="border-b border-[#E4E7E5] pb-4">
        <p className="text-xs font-medium text-[#0F5C43]">
          Live Google Places Discovery
        </p>
        <h2 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-[#141A16]">
          Scenic Spots Along the Way
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#5A665E]">
          Explore real waterfalls, hot springs, miradores, wildlife reserves, and coffee stops between Manuel Antonio and La Fortuna. Results appear on the map as amber pins.
        </p>
      </div>

      {/* Custom Corridor Search */}
      <form onSubmit={handleCustomSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B776F]" />
          <input
            type="text"
            value={customQuery}
            onChange={(e) => setCustomQuery(e.target.value)}
            placeholder="e.g. hanging bridges, sloth sanctuary, bakery..."
            className="w-full rounded-lg border border-[#D4DCD7] bg-white py-2 pr-3 pl-9 text-sm text-[#141A16] placeholder:text-[#7A877E] focus:border-[#0F5C43] focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/15"
          />
        </div>
        <button
          type="submit"
          disabled={isSearching || !customQuery.trim()}
          className="rounded-lg bg-[#0F5C43] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B4734] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          Search
        </button>
      </form>

      {/* Curated Category Controls */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-xs text-[#5A665E]">
          <span>Quick corridor themes</span>
          <label className="flex items-center gap-1.5">
            <span>Add to</span>
            <select
              value={targetDay}
              onChange={(e) => setTargetDay(Number(e.target.value))}
              className="rounded border border-[#D4DCD7] bg-white px-2 py-0.5 text-xs font-medium text-[#141A16] focus:border-[#0F5C43] focus:outline-none"
            >
              {availableDays.map((d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CORRIDOR_DISCOVERY_CATEGORIES.map((cat) => {
            const isActive = activeCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                disabled={isSearching}
                onClick={() =>
                  void runCorridorSearch(cat.query, cat.label, cat.id)
                }
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-[#0F5C43] bg-[#0F5C43] text-white'
                    : 'border-[#D4DCD7] bg-white text-[#2C352F] hover:border-[#0F5C43]/50 hover:bg-[#F1F4F2]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading State */}
      {isSearching && (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-[#E4E7E5] bg-white px-4 py-10 text-xs font-medium text-[#5A665E]">
          <Loader2 className="h-4 w-4 animate-spin text-[#0F5C43]" />
          Searching live Google Maps places along the corridor...
        </div>
      )}

      {/* Error State */}
      {error && !isSearching && (
        <div
          role="alert"
          className="rounded-lg border border-[#F5D0A9] bg-[#FFF8F0] px-4 py-3 text-xs text-[#9A3412]"
        >
          {error}
        </div>
      )}

      {/* Empty Initial Prompt */}
      {!isSearching && !error && discoverySpots.length === 0 && !lastQueryLabel && (
        <div className="rounded-lg border border-[#E4E7E5] bg-white px-5 py-8 text-center">
          <Compass className="mx-auto h-7 w-7 text-[#0F5C43]" />
          <p className="mt-2.5 text-sm font-semibold text-[#141A16]">
            Pick a theme to explore the route
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#5A665E]">
            Choose a category above—like Waterfalls &amp; Hot Springs or Miradores &amp; Bridges—to pull live Google Maps recommendations between Manuel Antonio and La Fortuna.
          </p>
        </div>
      )}

      {/* Empty Search Results */}
      {!isSearching && !error && discoverySpots.length === 0 && lastQueryLabel && (
        <div className="rounded-lg border border-[#E4E7E5] bg-white px-5 py-6 text-center text-xs text-[#5A665E]">
          No places returned for &ldquo;{lastQueryLabel}&rdquo;. Try another keyword or theme.
        </div>
      )}

      {/* Live Results List */}
      {!isSearching && discoverySpots.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs text-[#5A665E]">
            <span>
              {discoverySpots.length} places found
              {lastQueryLabel ? ` for ${lastQueryLabel}` : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                onDiscoverySpotsChange([]);
                setActiveCategoryId(null);
                setLastQueryLabel(null);
              }}
              className="font-medium text-[#5A665E] hover:text-[#141A16]"
            >
              Clear pins
            </button>
          </div>

          {discoverySpots.map((spot) => {
            const alreadyAdded = Boolean(existingPlaceIds[spot.placeId]);
            return (
              <div
                key={spot.placeId}
                className="flex gap-3.5 rounded-lg border border-[#E4E7E5] bg-white p-3.5 transition-colors hover:border-[#C2CEC7]"
              >
                {spot.photoURI ? (
                  <img
                    src={spot.photoURI}
                    alt={spot.displayName}
                    referrerPolicy="no-referrer"
                    className="h-20 w-24 shrink-0 rounded-md bg-[#E8EEEA] object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-md bg-[#EEF2EF] text-[#0F5C43]">
                    <Compass className="h-5 w-5" />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#5A665E]">
                    <span>{spot.primaryTypeDisplayName || 'Scenic stop'}</span>
                    {spot.rating != null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 font-mono text-[#141A16] tabular-nums">
                          <Star className="h-3 w-3 fill-[#B45309] text-[#B45309]" />
                          {spot.rating.toFixed(1)}
                          {spot.userRatingCount != null && (
                            <span className="text-[#6B776F]">
                              ({spot.userRatingCount.toLocaleString()})
                            </span>
                          )}
                        </span>
                      </>
                    )}
                  </div>

                  <h3 className="mt-0.5 truncate text-sm font-semibold text-[#141A16]">
                    {spot.displayName}
                  </h3>

                  {spot.formattedAddress && (
                    <p className="mt-0.5 truncate text-xs text-[#5A665E]">
                      {spot.formattedAddress}
                    </p>
                  )}

                  {spot.editorialSummary && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#4A554E]">
                      {spot.editorialSummary}
                    </p>
                  )}

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => onAddSpot(spot, targetDay)}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        alreadyAdded
                          ? 'bg-[#EEF2EF] text-[#5A665E]'
                          : 'bg-[#0F5C43] text-white hover:bg-[#0B4734]'
                      }`}
                    >
                      {alreadyAdded ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          In Itinerary
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          Add to Day {targetDay}
                        </>
                      )}
                    </button>

                    {spot.googleMapsURI && (
                      <a
                        href={spot.googleMapsURI}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[#5A665E] hover:text-[#141A16] whitespace-nowrap"
                      >
                        Maps
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
