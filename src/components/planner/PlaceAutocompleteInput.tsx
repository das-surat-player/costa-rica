import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Plus, Search, X } from 'lucide-react';
import type { LivePlaceInfo } from '../../types/trip';
import { useAutocompleteSuggestions } from '../../hooks/useAutocompleteSuggestions';
import { extractLivePlaceInfo } from '../../hooks/usePlaceResolver';
import { isQuotaError, notifyQuotaExceeded } from '../../data/costaRicaSeed';

interface PlaceAutocompleteInputProps {
  availableDays: number[];
  defaultDay: number;
  autoFocus?: boolean;
  onAddPlace: (
    place: LivePlaceInfo,
    day: number,
    insertBeforeDestination: boolean
  ) => void;
  onClose?: () => void;
}

const FETCH_FIELDS = [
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

export function PlaceAutocompleteInput({
  availableDays,
  defaultDay,
  autoFocus = false,
  onAddPlace,
  onClose,
}: PlaceAutocompleteInputProps) {
  const placesLib = useMapsLibrary('places');
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [selectedDay, setSelectedDay] = useState(defaultDay);
  const [insertBeforeLast, setInsertBeforeLast] = useState(true);
  const [isSelecting, setIsSelecting] = useState(false);
  const [selectError, setSelectError] = useState<string | null>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(query);

  useEffect(() => {
    setSelectedDay(defaultDay);
  }, [defaultDay]);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  const handleInput = useCallback((event: FormEvent<HTMLInputElement>) => {
    setQuery(event.currentTarget.value);
    setSelectError(null);
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setIsSelecting(true);
      setSelectError(null);

      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({ fields: FETCH_FIELDS });
        const info = extractLivePlaceInfo(place);
        if (!info) {
          setSelectError('Selected place is missing coordinates.');
          return;
        }
        onAddPlace(info, selectedDay, insertBeforeLast);
        setQuery('');
        resetSession();
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          notifyQuotaExceeded();
        }
        console.error('Failed to load place details:', err);
        setSelectError(
          err instanceof Error
            ? err.message
            : 'Unable to load details for that place.'
        );
      } finally {
        setIsSelecting(false);
      }
    },
    [placesLib, onAddPlace, selectedDay, insertBeforeLast, resetSession]
  );

  return (
    <div className="rounded-lg border border-[#D4DCD7] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#141A16]">
          Add a stop in Costa Rica
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close stop search"
            className="rounded-md p-1 text-[#5A665E] transition-colors hover:bg-[#F1F4F2] hover:text-[#141A16]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="relative mt-2.5">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B776F]" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onInput={handleInput}
          placeholder="Search waterfalls, miradores, cafes, towns..."
          className="w-full rounded-lg border border-[#D4DCD7] bg-[#F8F9F8] py-2 pr-9 pl-9 text-sm text-[#141A16] placeholder:text-[#7A877E] focus:border-[#0F5C43] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F5C43]/15"
        />
        {(isLoading || isSelecting) && (
          <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-[#0F5C43]" />
        )}
        {query && !isLoading && !isSelecting && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              resetSession();
            }}
            aria-label="Clear search"
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-[#6B776F] hover:text-[#141A16]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A665E]">
        <label className="flex items-center gap-1.5">
          <span>Assign to</span>
          <select
            value={selectedDay}
            onChange={(e) => setSelectedDay(Number(e.target.value))}
            className="rounded-md border border-[#D4DCD7] bg-white px-2 py-1 text-xs font-medium text-[#141A16] focus:border-[#0F5C43] focus:outline-none"
          >
            {availableDays.map((dayNum) => (
              <option key={dayNum} value={dayNum}>
                Day {dayNum}
              </option>
            ))}
          </select>
        </label>

        <label className="flex cursor-pointer items-center gap-1.5 select-none">
          <input
            type="checkbox"
            checked={insertBeforeLast}
            onChange={(e) => setInsertBeforeLast(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-[#B8C4BC] accent-[#0F5C43]"
          />
          <span>Insert along route (before finish)</span>
        </label>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-2.5 flex items-center justify-between rounded-md border border-[#F5D0A9] bg-[#FFF8F0] px-3 py-2 text-xs text-[#9A3412]"
        >
          <span>Search failed to load predictions.</span>
          <button
            type="button"
            onClick={retry}
            className="font-semibold underline hover:text-[#7C2D12]"
          >
            Retry
          </button>
        </div>
      )}

      {selectError && (
        <div
          role="alert"
          className="mt-2.5 rounded-md border border-[#F5D0A9] bg-[#FFF8F0] px-3 py-2 text-xs text-[#9A3412]"
        >
          {selectError}
        </div>
      )}

      {suggestions.length > 0 && (
        <ul className="mt-2.5 divide-y divide-[#E4E7E5] overflow-hidden rounded-lg border border-[#E4E7E5] bg-white">
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  disabled={isSelecting}
                  onClick={() => void handleSelectSuggestion(suggestion)}
                  className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-[#F1F4F2] disabled:opacity-60"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5C43]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[#141A16]">
                      {pred.mainText?.text || pred.text.text}
                    </div>
                    {pred.secondaryText?.text && (
                      <div className="truncate text-xs text-[#5A665E]">
                        {pred.secondaryText.text}
                      </div>
                    )}
                  </div>
                  <Plus className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5C43]" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {query.trim().length >= 2 &&
        !isLoading &&
        !error &&
        suggestions.length === 0 && (
          <p className="mt-2.5 text-xs text-[#5A665E]">
            No matching places found in Costa Rica for &ldquo;{query.trim()}&rdquo;.
          </p>
        )}
    </div>
  );
}
