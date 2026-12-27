export interface Coordinates {
  lat: number;
  lng: number;
}

export type KeralaRegion = 'North' | 'Central' | 'South';

export interface KeralaDistrict {
  id: string;
  name: string;
  headquarters: string;
  region: KeralaRegion;
  center: Coordinates;
  zoom: number;
}

export type MarkerCategory = 'landmark' | 'stay' | 'food' | 'transit' | 'custom';

export interface CustomMarkerItem {
  id: string;
  label: string;
  category: MarkerCategory;
  position: Coordinates;
  notes?: string;
  createdAt: string;
}

export interface RouteStepSummary {
  instructions: string;
  maneuver: string | null;
  distanceText: string;
  durationText: string;
}

export interface ComputedRouteInfo {
  distanceMeters: number;
  durationMillis: number;
  distanceText: string;
  durationText: string;
  description: string | null;
  steps: RouteStepSummary[];
}

export type MapViewMode = 'roadmap' | 'satellite' | 'hybrid';

export type PickMode = 'none' | 'start' | 'destination' | 'marker';

export interface LiveLocationState {
  coords: Coordinates;
  accuracyMeters: number | null;
  timestamp: number;
}

export interface KeralaMapProps {
  /** Google Maps Platform API key. Optional if already wrapped in an <APIProvider>. */
  apiKey?: string;
  /** Cloud-styled Map ID or "DEMO_MAP_ID" (required for AdvancedMarker). */
  mapId?: string;
  /** Current map view type. */
  mapView?: MapViewMode;
  /** Starting coordinate for driving directions. */
  startPoint?: Coordinates | null;
  /** Optional display label for the starting coordinate. */
  startLabel?: string;
  /** Destination coordinate for driving directions. */
  destinationPoint?: Coordinates | null;
  /** Optional display label for the destination coordinate. */
  destinationLabel?: string;
  /** Trigger key to request a driving route when user submits. */
  routeRequestId?: number;
  /** Custom user-placed markers. */
  customMarkers?: CustomMarkerItem[];
  /** Whether to show pins for all 14 Kerala districts. */
  showDistrictMarkers?: boolean;
  /** Active district to pan and zoom toward. */
  selectedDistrict?: KeralaDistrict | null;
  /** Increment to force re-centering on the active district even if unchanged. */
  districtFocusId?: number;
  /** Increment to reset the camera to frame all of Kerala. */
  resetViewId?: number;
  /** Live GPS location from browser geolocation API. */
  liveLocation?: LiveLocationState | null;
  /** Increment to pan and zoom to liveLocation. */
  liveFocusId?: number;
  /** Current map click interaction mode. */
  pickMode?: PickMode;
  /** CSS class name for the outer map container. */
  className?: string;
  /** Extra padding (px) when fitting route bounds (useful with sidebars). */
  fitBoundsPadding?: google.maps.Padding;
  /** Fired when user clicks the map surface. */
  onMapClick?: (coords: Coordinates) => void;
  /** Fired when user sets a district or marker as route start. */
  onSelectAsStart?: (coords: Coordinates, label: string) => void;
  /** Fired when user sets a district or marker as route destination. */
  onSelectAsDestination?: (coords: Coordinates, label: string) => void;
  /** Fired when user deletes a custom marker from its info window. */
  onDeleteMarker?: (markerId: string) => void;
  /** Fired when a driving route finishes computing. */
  onRouteComputed?: (info: ComputedRouteInfo | null) => void;
  /** Fired when route calculation starts or finishes. */
  onRouteLoadingChange?: (loading: boolean) => void;
  /** Fired when route calculation encounters an error. */
  onRouteError?: (message: string | null) => void;
  /** Fired when a district marker is clicked. */
  onDistrictSelect?: (district: KeralaDistrict) => void;
}
