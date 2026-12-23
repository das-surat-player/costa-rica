import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  Car,
  ExternalLink,
  FileText,
  GripVertical,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  DistanceUnit,
  LegSummary,
  LivePlaceInfo,
  TripStop,
} from '../../types/trip';
import {
  formatDistance,
  formatDuration,
  formatStayMinutes,
} from '../../data/costaRicaSeed';

interface SortableStopCardProps {
  stop: TripStop;
  place?: LivePlaceInfo;
  index: number;
  totalStops: number;
  availableDays: number[];
  outgoingLeg?: LegSummary;
  distanceUnit: DistanceUnit;
  isSelected: boolean;
  isDragEnabled: boolean;
  isLegHighlighted: boolean;
  onSelect: () => void;
  onHoverChange: (hovered: boolean) => void;
  onLegHoverChange: (hovered: boolean) => void;
  onChangeDay: (day: number) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onOpenNote: () => void;
  onRemove: () => void;
}

export function SortableStopCard({
  stop,
  place,
  index,
  totalStops,
  availableDays,
  outgoingLeg,
  distanceUnit,
  isSelected,
  isDragEnabled,
  isLegHighlighted,
  onSelect,
  onHoverChange,
  onLegHoverChange,
  onChangeDay,
  onMoveUp,
  onMoveDown,
  onOpenNote,
  onRemove,
}: SortableStopCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stop.id, disabled: !isDragEnabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isFirst = index === 0;
  const isLast = index === totalStops - 1;
  const roleLabel = isFirst ? 'Start' : isLast ? 'Finish' : 'Scenic stop';
  const badgeClasses = isFirst
    ? 'bg-[#0F5C43] text-white'
    : isLast
      ? 'bg-[#141A16] text-white'
      : 'bg-[#F1F4F2] text-[#141A16] border border-[#C7D2CB]';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={isDragging ? 'relative z-30 opacity-95' : 'relative'}
    >
      <div
        onMouseEnter={() => onHoverChange(true)}
        onMouseLeave={() => onHoverChange(false)}
        className={`group rounded-lg border bg-white p-3.5 transition-colors duration-150 ${
          isSelected
            ? 'border-[#0F5C43] bg-[#F4F9F6]'
            : 'border-[#E4E7E5] hover:border-[#C2CEC7]'
        } ${isDragging ? 'shadow-lg' : ''}`}
      >
        <div className="flex items-start gap-2.5">
          {/* Drag Handle */}
          <button
            type="button"
            disabled={!isDragEnabled}
            aria-label={`Drag to reorder ${place?.displayName || stop.labelFallback}`}
            title={
              isDragEnabled
                ? 'Drag to reorder stop'
                : 'Switch to All Days to drag across days'
            }
            {...attributes}
            {...listeners}
            className={`mt-0.5 flex h-7 w-5 shrink-0 items-center justify-center rounded text-[#8B978F] transition-colors ${
              isDragEnabled
                ? 'cursor-grab hover:bg-[#F1F4F2] hover:text-[#141A16] active:cursor-grabbing'
                : 'cursor-not-allowed opacity-35'
            }`}
          >
            <GripVertical className="h-4 w-4" />
          </button>

          {/* Stop Order Number */}
          <button
            type="button"
            onClick={onSelect}
            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold transition-transform hover:scale-105 ${badgeClasses}`}
            title="Center map on this stop"
          >
            {index + 1}
          </button>

          {/* Main Stop Info */}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={onSelect}
                className="min-w-0 flex-1 text-left focus:outline-none"
              >
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-[#5A665E]">
                  <span className="font-semibold text-[#0F5C43]">
                    {roleLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{stop.bestTimeOfDay}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatStayMinutes(stop.plannedStayMinutes)}
                  </span>
                  {place?.rating != null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 font-mono text-[#141A16] tabular-nums">
                        <Star className="h-3 w-3 fill-[#B45309] text-[#B45309]" />
                        {place.rating.toFixed(1)}
                        {place.userRatingCount != null && (
                          <span className="text-[#6B776F]">
                            ({place.userRatingCount.toLocaleString()})
                          </span>
                        )}
                      </span>
                    </>
                  )}
                </div>

                <h3 className="mt-1 truncate text-[15px] font-semibold text-[#141A16] group-hover:text-[#0F5C43]">
                  {place?.displayName || stop.labelFallback}
                </h3>

                {place?.formattedAddress ? (
                  <p className="mt-0.5 truncate text-xs text-[#5A665E]">
                    {place.formattedAddress}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-[#7A877E]">
                    Resolving live Google Maps location...
                  </p>
                )}
              </button>

              {/* Compact Reorder + Delete Controls */}
              <div className="flex shrink-0 items-center gap-0.5">
                {isDragEnabled && (
                  <>
                    <button
                      type="button"
                      disabled={isFirst}
                      onClick={onMoveUp}
                      title="Move stop earlier"
                      aria-label="Move stop earlier"
                      className="rounded p-1 text-[#6B776F] transition-colors hover:bg-[#F1F4F2] hover:text-[#141A16] disabled:opacity-25"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={onMoveDown}
                      title="Move stop later"
                      aria-label="Move stop later"
                      className="rounded p-1 text-[#6B776F] transition-colors hover:bg-[#F1F4F2] hover:text-[#141A16] disabled:opacity-25"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                {totalStops > 2 && (
                  <button
                    type="button"
                    onClick={onRemove}
                    title="Remove stop"
                    aria-label={`Remove ${place?.displayName || stop.labelFallback}`}
                    className="rounded p-1 text-[#6B776F] transition-colors hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Scenic Note Excerpt */}
            {stop.notes && (
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#3E4942]">
                {stop.notes}
              </p>
            )}

            {/* Footer Controls Row */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF0EE] pt-2">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-[#5A665E]">
                  <span className="sr-only">Assigned day</span>
                  <select
                    value={stop.day}
                    onChange={(e) => onChangeDay(Number(e.target.value))}
                    className="rounded border border-[#D4DCD7] bg-[#F8F9F8] px-1.5 py-0.5 text-xs font-medium text-[#141A16] focus:border-[#0F5C43] focus:outline-none"
                  >
                    {availableDays.map((dayNum) => (
                      <option key={dayNum} value={dayNum}>
                        Day {dayNum}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={onOpenNote}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5C43] hover:text-[#0B4734] whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {stop.notes ? 'Edit note' : 'Add note'}
                </button>
              </div>

              {place?.googleMapsURI && (
                <a
                  href={place.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#5A665E] transition-colors hover:text-[#141A16] whitespace-nowrap"
                >
                  Maps
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Drive-Time Leg Summary Connector to Next Stop */}
      {outgoingLeg && !isLast && (
        <div
          onMouseEnter={() => onLegHoverChange(true)}
          onMouseLeave={() => onLegHoverChange(false)}
          className="ml-8 flex items-center gap-3 py-1.5 pl-3"
        >
          <div
            className={`h-6 w-px border-l border-dashed transition-colors ${
              isLegHighlighted ? 'border-[#D97706]' : 'border-[#B8C4BC]'
            }`}
          />
          <button
            type="button"
            onClick={() => onLegHoverChange(!isLegHighlighted)}
            className={`inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-xs transition-colors ${
              isLegHighlighted
                ? 'bg-[#FEF3C7] text-[#92400E]'
                : 'bg-[#F1F4F2] text-[#4A554E] hover:bg-[#E6ECE8] hover:text-[#141A16]'
            }`}
          >
            <Car className="h-3.5 w-3.5 shrink-0" />
            <span className="font-mono font-semibold tabular-nums">
              {formatDuration(outgoingLeg.durationMillis)}
            </span>
            <span aria-hidden="true" className="opacity-50">
              ·
            </span>
            <span className="font-mono tabular-nums">
              {formatDistance(outgoingLeg.distanceMeters, distanceUnit)}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
