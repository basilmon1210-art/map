import type { Coordinates } from './keralaMap';

export const EMBED_MESSAGE_SOURCE = 'kerala-atlas-map' as const;
export const DEFAULT_TRUSTED_PARENT_ORIGIN = 'https://al-arabia-store.pages.dev';

export type EmbedCommandType =
  | 'SET_CENTER'
  | 'SET_RESTAURANT'
  | 'SET_CUSTOMER'
  | 'UPDATE_RIDER'
  | 'REMOVE_RIDER'
  | 'DRAW_ROUTE'
  | 'CLEAR_ROUTE'
  | 'SET_RADIUS'
  | 'SET_ZOOM'
  | 'FIT_BOUNDS'
  | 'ENABLE_LOCATION_PICKER';

export type EmbedEventType =
  | 'MAP_READY'
  | 'LOCATION_SELECTED'
  | 'MAP_ERROR'
  | 'AUTH_ERROR'
  | 'ROUTE_ERROR';

export interface RestaurantMarkerState {
  position: Coordinates;
  label: string;
  address?: string;
}

export interface CustomerMarkerState {
  position: Coordinates;
  label: string;
  draggable: boolean;
}

export interface RiderMarkerState {
  id: string;
  position: Coordinates;
  label: string;
  heading?: number;
  status?: string;
  updatedAt: number;
}

export interface ExternalRouteState {
  id: string;
  path: Coordinates[];
  color: string;
  strokeWeight: number;
  strokeOpacity: number;
  fitBounds?: boolean;
}

export interface DeliveryRadiusState {
  center: Coordinates;
  radiusMeters: number;
  color: string;
  fillOpacity: number;
  strokeWeight: number;
}

export interface EmbedBoundsLiteral {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface FitBoundsRequest {
  id: number;
  bounds?: EmbedBoundsLiteral;
  points?: Coordinates[];
  padding?: number;
}

export interface SetCenterPayload {
  lat: number;
  lng: number;
  zoom?: number;
}

export interface SetRestaurantPayload {
  lat: number;
  lng: number;
  label?: string;
  address?: string;
}

export interface SetCustomerPayload {
  lat: number;
  lng: number;
  label?: string;
  draggable?: boolean;
}

export interface UpdateRiderPayload {
  id: string;
  lat: number;
  lng: number;
  label?: string;
  heading?: number;
  status?: string;
}

export interface RemoveRiderPayload {
  id: string;
}

export interface DrawRoutePayload {
  id: string;
  path: Coordinates[];
  color: string;
  strokeWeight: number;
  strokeOpacity: number;
  fitBounds: boolean;
}

export interface ClearRoutePayload {
  id?: string;
}

export interface SetRadiusPayload {
  center?: Coordinates;
  radiusMeters: number;
  color: string;
  fillOpacity: number;
  strokeWeight: number;
}

export interface SetZoomPayload {
  zoom: number;
}

export interface FitBoundsPayload {
  bounds?: EmbedBoundsLiteral;
  points?: Coordinates[];
  padding: number;
}

export interface EnableLocationPickerPayload {
  enabled: boolean;
  draggable: boolean;
  emitOnTap: boolean;
}

export type ParsedEmbedCommand =
  | { type: 'SET_CENTER'; payload: SetCenterPayload }
  | { type: 'SET_RESTAURANT'; payload: SetRestaurantPayload }
  | { type: 'SET_CUSTOMER'; payload: SetCustomerPayload }
  | { type: 'UPDATE_RIDER'; payload: UpdateRiderPayload }
  | { type: 'REMOVE_RIDER'; payload: RemoveRiderPayload }
  | { type: 'DRAW_ROUTE'; payload: DrawRoutePayload }
  | { type: 'CLEAR_ROUTE'; payload: ClearRoutePayload }
  | { type: 'SET_RADIUS'; payload: SetRadiusPayload }
  | { type: 'SET_ZOOM'; payload: SetZoomPayload }
  | { type: 'FIT_BOUNDS'; payload: FitBoundsPayload }
  | { type: 'ENABLE_LOCATION_PICKER'; payload: EnableLocationPickerPayload };

export interface EmbedEventEnvelope<T extends Record<string, unknown> = Record<string, unknown>> {
  source: typeof EMBED_MESSAGE_SOURCE;
  type: EmbedEventType;
  payload: T & { timestamp: number };
}
