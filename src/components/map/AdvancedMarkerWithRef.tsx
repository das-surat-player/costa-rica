import type { ReactNode } from 'react';
import {
  AdvancedMarker,
  type AdvancedMarkerProps,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';

type AdvancedMarkerInstance = google.maps.marker.AdvancedMarkerElement;

interface AdvancedMarkerWithRefProps
  extends Omit<AdvancedMarkerProps, 'onClick'> {
  children?: ReactNode;
  onMarkerClick: (marker: AdvancedMarkerInstance) => void;
}

/**
 * Wraps @vis.gl/react-google-maps AdvancedMarker with useAdvancedMarkerRef
 * so clicking the marker hands the native AdvancedMarkerElement instance to
 * anchor an InfoWindow cleanly.
 */
export function AdvancedMarkerWithRef({
  children,
  onMarkerClick,
  ...advancedMarkerProps
}: AdvancedMarkerWithRefProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      onClick={() => {
        if (marker) {
          onMarkerClick(marker);
        }
      }}
      {...advancedMarkerProps}
    >
      {children}
    </AdvancedMarker>
  );
}
