import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Bike, Minus, Navigation, Plus, Store, UserRound } from 'lucide-react';
import { KERALA_CENTER } from '../data/keralaDistricts';
import {
  DEFAULT_TRUSTED_PARENT_ORIGIN,
  type CustomerMarkerState,
  type DeliveryRadiusState,
  type EmbedEventType,
  type ExternalRouteState,
  type FitBoundsRequest,
  type RestaurantMarkerState,
  type RiderMarkerState,
} from '../types/embed';
import type { Coordinates, LiveLocationState } from '../types/keralaMap';
import {
  getAllowedParentOrigins,
  isOriginAllowed,
  parseEmbedCommand,
  postEmbedEvent,
} from '../utils/embedMessaging';

// Restaurant retains its own accessible controls, interactive, clustered markers
// and local road overlays. Keep the original embed contract for other consumers.
const restaurantOverlay = new URLSearchParams(window.location.search).get('overlay') === 'restaurant';
const nightStyles: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#202b33' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#e6e4df' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#202b33' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#50555b' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#223846' }] },
];
const DEFAULT_MAP_ID = 'DEMO_MAP_ID';

interface EmbeddedRestaurantMapProps {
  apiKey: string;
  mapId?: string;
}

interface EmbedCameraCommand {
  id: number;
  center?: Coordinates;
  zoom?: number;
}

interface TerminalErrorState {
  eventType: 'AUTH_ERROR' | 'MAP_ERROR';
  code: string;
  message: string;
}

function EmbedMapOverlays({
  routes,
  radius,
  liveLocation,
  cameraCommand,
  fitBoundsRequest,
  restaurant,
  customer,
  riders,
  onReady,
}: {
  routes: Record<string, ExternalRouteState>;
  radius: DeliveryRadiusState | null;
  liveLocation: LiveLocationState | null;
  cameraCommand: EmbedCameraCommand | null;
  fitBoundsRequest: FitBoundsRequest | null;
  restaurant: RestaurantMarkerState | null;
  customer: CustomerMarkerState | null;
  riders: Record<string, RiderMarkerState>;
  onReady: () => void;
}) {
  const map = useMap();
  const readyEmittedRef = useRef(false);
  const polylinesRef = useRef<Record<string, google.maps.Polyline>>({});
  const radiusCircleRef = useRef<google.maps.Circle | null>(null);
  const gpsCircleRef = useRef<google.maps.Circle | null>(null);
  const lastCameraIdRef = useRef<number>(0);
  const lastFitIdRef = useRef<number>(0);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  });

  // Notify parent once the underlying Google Map instance is ready.
  useEffect(() => {
    if (!map || readyEmittedRef.current) return;
    const ready = () => {
      readyEmittedRef.current = true;
      onReadyRef.current();
    };
    if (!restaurantOverlay) return ready();
    // Construction can succeed even when Google subsequently rejects authorization.
    const listener = google.maps.event.addListenerOnce(map, 'tilesloaded', ready);
    return () => listener.remove();
  }, [map]);

  // Apply explicit SET_CENTER / SET_ZOOM commands without recreating the map.
  useEffect(() => {
    if (!map || !cameraCommand || cameraCommand.id === lastCameraIdRef.current) return;
    lastCameraIdRef.current = cameraCommand.id;
    if (restaurantOverlay && cameraCommand.center) {
      map.moveCamera({ center: cameraCommand.center, zoom: cameraCommand.zoom });
      return;
    }
    if (cameraCommand.center) {
      map.panTo(cameraCommand.center);
    }
    if (cameraCommand.zoom !== undefined) {
      map.setZoom(cameraCommand.zoom);
    }
  }, [map, cameraCommand]);

  // Apply FIT_BOUNDS commands (explicit bounds, explicit points, or auto-fit visible state).
  useEffect(() => {
    if (!map || !fitBoundsRequest || fitBoundsRequest.id === lastFitIdRef.current) return;
    lastFitIdRef.current = fitBoundsRequest.id;
    const padding = fitBoundsRequest.padding ?? 48;

    if (fitBoundsRequest.bounds) {
      map.fitBounds(fitBoundsRequest.bounds, padding);
      return;
    }

    const pts: Coordinates[] = [];
    if (fitBoundsRequest.points && fitBoundsRequest.points.length > 0) {
      pts.push(...fitBoundsRequest.points);
    } else {
      if (restaurant) pts.push(restaurant.position);
      if (customer) pts.push(customer.position);
      for (const r of Object.values(riders)) {
        pts.push(r.position);
      }
      for (const rt of Object.values(routes)) {
        pts.push(...rt.path);
      }
      if (liveLocation) pts.push(liveLocation.coords);
    }

    if (pts.length === 0) return;
    if (pts.length === 1) {
      map.panTo(pts[0]);
      if ((map.getZoom() ?? 0) < 15) map.setZoom(15);
      return;
    }

    let north = -90;
    let south = 90;
    let east = -180;
    let west = 180;
    for (const p of pts) {
      if (p.lat > north) north = p.lat;
      if (p.lat < south) south = p.lat;
      if (p.lng > east) east = p.lng;
      if (p.lng < west) west = p.lng;
    }
    map.fitBounds({ north, south, east, west }, padding);
  }, [map, fitBoundsRequest, restaurant, customer, riders, routes, liveLocation]);

  // Manage externally supplied route polylines in place (zero Routes API calls).
  useEffect(() => {
    if (!map) return;
    const active = polylinesRef.current;

    for (const existingId of Object.keys(active)) {
      if (!routes[existingId]) {
        active[existingId].setMap(null);
        delete active[existingId];
      }
    }

    for (const [routeId, route] of Object.entries(routes)) {
      if (!active[routeId]) {
        active[routeId] = new google.maps.Polyline({
          map,
          path: route.path,
          strokeColor: route.color,
          strokeWeight: route.strokeWeight,
          strokeOpacity: route.strokeOpacity,
          clickable: false,
          zIndex: 15,
        });
      } else {
        active[routeId].setOptions({
          path: route.path,
          strokeColor: route.color,
          strokeWeight: route.strokeWeight,
          strokeOpacity: route.strokeOpacity,
        });
        if (active[routeId].getMap() !== map) {
          active[routeId].setMap(map);
        }
      }
    }
  }, [map, routes]);

  // Manage delivery radius circle in place.
  useEffect(() => {
    if (!map) return;
    if (!radius || radius.radiusMeters <= 0) {
      if (radiusCircleRef.current) {
        radiusCircleRef.current.setMap(null);
      }
      return;
    }

    if (!radiusCircleRef.current) {
      radiusCircleRef.current = new google.maps.Circle({
        map,
        center: radius.center,
        radius: radius.radiusMeters,
        strokeColor: radius.color,
        strokeOpacity: 0.75,
        strokeWeight: radius.strokeWeight,
        fillColor: radius.color,
        fillOpacity: radius.fillOpacity,
        clickable: false,
        zIndex: 5,
      });
    } else {
      radiusCircleRef.current.setOptions({
        center: radius.center,
        radius: radius.radiusMeters,
        strokeColor: radius.color,
        strokeWeight: radius.strokeWeight,
        fillColor: radius.color,
        fillOpacity: radius.fillOpacity,
      });
      if (radiusCircleRef.current.getMap() !== map) {
        radiusCircleRef.current.setMap(map);
      }
    }
  }, [map, radius]);

  // Manage live GPS accuracy circle in place.
  useEffect(() => {
    if (!map) return;
    const accuracy = liveLocation?.accuracyMeters ?? 0;
    if (!liveLocation || accuracy <= 0) {
      if (gpsCircleRef.current) {
        gpsCircleRef.current.setMap(null);
      }
      return;
    }

    if (!gpsCircleRef.current) {
      gpsCircleRef.current = new google.maps.Circle({
        map,
        center: liveLocation.coords,
        radius: Math.min(accuracy, 5000),
        fillColor: '#2563EB',
        fillOpacity: 0.14,
        strokeColor: '#2563EB',
        strokeOpacity: 0.45,
        strokeWeight: 1,
        clickable: false,
        zIndex: 4,
      });
    } else {
      gpsCircleRef.current.setCenter(liveLocation.coords);
      gpsCircleRef.current.setRadius(Math.min(accuracy, 5000));
      if (gpsCircleRef.current.getMap() !== map) {
        gpsCircleRef.current.setMap(map);
      }
    }
  }, [map, liveLocation]);

  // Cleanup imperative overlays only when component unmounts.
  useEffect(() => {
    return () => {
      Object.values(polylinesRef.current).forEach((line) => line.setMap(null));
      polylinesRef.current = {};
      if (radiusCircleRef.current) {
        radiusCircleRef.current.setMap(null);
        radiusCircleRef.current = null;
      }
      if (gpsCircleRef.current) {
        gpsCircleRef.current.setMap(null);
        gpsCircleRef.current = null;
      }
    };
  }, []);

  return null;
}

function EmbedZoomControls({
  gpsActive,
  gpsPending,
  onToggleGps,
}: {
  gpsActive: boolean;
  gpsPending: boolean;
  onToggleGps: () => void;
}) {
  const map = useMap();

  return (
    <div className="pointer-events-auto absolute right-3 bottom-4 z-10 flex flex-col gap-1.5">
      <button
        type="button"
        onClick={onToggleGps}
        aria-label={gpsActive ? 'Stop live GPS' : 'Show my GPS location'}
        title={gpsActive ? 'Stop live GPS' : 'Show my GPS location'}
        className={`flex h-10 w-10 items-center justify-center rounded-lg border shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
          gpsActive
            ? 'border-[#2563EB] bg-[#2563EB] text-white'
            : 'border-[#E2E8E5] bg-white text-[#2563EB] hover:bg-[#F6F8F7]'
        } ${gpsPending ? 'opacity-70' : ''}`}
      >
        <Navigation className="h-4 w-4" />
      </button>
      <div className="flex flex-col overflow-hidden rounded-lg border border-[#E2E8E5] bg-white shadow-sm">
        <button
          type="button"
          onClick={() => map?.setZoom((map.getZoom() ?? 12) + 1)}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-10 w-10 items-center justify-center border-b border-[#E2E8E5] text-[#14211D] transition-colors hover:bg-[#F6F8F7]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => map?.setZoom((map.getZoom() ?? 12) - 1)}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-10 w-10 items-center justify-center text-[#14211D] transition-colors hover:bg-[#F6F8F7]"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function EmbeddedMapInner({
  mapId = DEFAULT_MAP_ID,
  emitEvent,
  onVerifiedOrigin,
  onTerminalError,
  terminalError,
}: {
  mapId?: string;
  emitEvent: (type: EmbedEventType, payload: Record<string, unknown>) => void;
  onVerifiedOrigin: (origin: string) => void;
  onTerminalError: (error: TerminalErrorState) => void;
  terminalError: TerminalErrorState | null;
}) {
  const status = useApiLoadingStatus();
  const [standard, setStandard] = useState(false);
  const [restaurant, setRestaurant] = useState<RestaurantMarkerState | null>(null);
  const [customer, setCustomer] = useState<CustomerMarkerState | null>(null);
  const [riders, setRiders] = useState<Record<string, RiderMarkerState>>({});
  const [routes, setRoutes] = useState<Record<string, ExternalRouteState>>({});
  const [radius, setRadius] = useState<DeliveryRadiusState | null>(null);
  const [cameraCommand, setCameraCommand] = useState<EmbedCameraCommand | null>(null);
  const [fitBoundsRequest, setFitBoundsRequest] = useState<FitBoundsRequest | null>(null);
  const [pickerEnabled, setPickerEnabled] = useState(false);
  const [pickerDraggable, setPickerDraggable] = useState(true);
  const [pickerEmitOnTap, setPickerEmitOnTap] = useState(true);

  const [liveLocation, setLiveLocation] = useState<LiveLocationState | null>(null);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsPending, setGpsPending] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  const restaurantRef = useRef<RestaurantMarkerState | null>(null);
  const cmdSeqRef = useRef(0);
  const fitSeqRef = useRef(0);
  const statusErrorReportedRef = useRef(false);

  const allowedOrigins = useMemo(() => getAllowedParentOrigins(), []);

  useEffect(() => {
    restaurantRef.current = restaurant;
  }, [restaurant]);

  // Monitor Maps JS loading status; report auth/load errors once without retrying.
  useEffect(() => {
    if (statusErrorReportedRef.current) return;
    if (status === APILoadingStatus.AUTH_FAILURE) {
      statusErrorReportedRef.current = true;
      const err: TerminalErrorState = {
        eventType: 'AUTH_ERROR',
        code: 'AUTH_FAILURE',
        message: 'Google Maps authentication failed. Check API key restrictions and enabled APIs.',
      };
      onTerminalError(err);
      emitEvent('AUTH_ERROR', {
        code: err.code,
        message: err.message,
        recommendedFallback: 'openstreetmap',
      });
    } else if (status === APILoadingStatus.FAILED) {
      statusErrorReportedRef.current = true;
      const err: TerminalErrorState = {
        eventType: 'MAP_ERROR',
        code: 'SCRIPT_LOAD_FAILED',
        message: 'Google Maps JavaScript API failed to load.',
      };
      onTerminalError(err);
      emitEvent('MAP_ERROR', {
        code: err.code,
        message: err.message,
        recoverable: false,
        recommendedFallback: 'openstreetmap',
      });
    }
  }, [status, emitEvent, onTerminalError]);

  // Validate and process commands from trusted parent origins.
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (window.parent !== window && event.source !== window.parent) return;
      if (!isOriginAllowed(event.origin, allowedOrigins)) return;
      onVerifiedOrigin(event.origin);

      const parsed = parseEmbedCommand(event.data);
      if (!parsed) return;

      if (!parsed.ok) {
        if (parsed.isRouteError) {
          emitEvent('ROUTE_ERROR', {
            code: 'INVALID_ROUTE_PAYLOAD',
            message: parsed.error,
          });
        } else {
          emitEvent('MAP_ERROR', {
            code: 'INVALID_COMMAND_PAYLOAD',
            message: parsed.error,
            recoverable: true,
            recommendedFallback: 'openstreetmap',
          });
        }
        return;
      }

      const { command } = parsed;
      switch (command.type) {
        case 'SET_CENTER': {
          if (restaurantOverlay && typeof event.data?.payload?.standard === 'boolean') {
            setStandard(event.data.payload.standard);
          }
          cmdSeqRef.current += 1;
          setCameraCommand({
            id: cmdSeqRef.current,
            center: { lat: command.payload.lat, lng: command.payload.lng },
            zoom: command.payload.zoom,
          });
          break;
        }
        case 'SET_ZOOM': {
          cmdSeqRef.current += 1;
          setCameraCommand({
            id: cmdSeqRef.current,
            zoom: command.payload.zoom,
          });
          break;
        }
        case 'SET_RESTAURANT': {
          const nextPos = { lat: command.payload.lat, lng: command.payload.lng };
          setRestaurant({
            position: nextPos,
            label: command.payload.label ?? 'Al Arabia Mandhi',
            address: command.payload.address,
          });
          setRadius((prev) => (prev ? { ...prev, center: nextPos } : prev));
          break;
        }
        case 'SET_CUSTOMER': {
          setCustomer({
            position: { lat: command.payload.lat, lng: command.payload.lng },
            label: command.payload.label ?? 'Delivery location',
            draggable: command.payload.draggable ?? true,
          });
          break;
        }
        case 'UPDATE_RIDER': {
          const { id, lat, lng, label, heading, status: riderStatus } = command.payload;
          setRiders((prev) => ({
            ...prev,
            [id]: {
              id,
              position: { lat, lng },
              label: label ?? `Rider ${id}`,
              heading,
              status: riderStatus,
              updatedAt: Date.now(),
            },
          }));
          break;
        }
        case 'REMOVE_RIDER': {
          setRiders((prev) => {
            if (!prev[command.payload.id]) return prev;
            const next = { ...prev };
            delete next[command.payload.id];
            return next;
          });
          break;
        }
        case 'DRAW_ROUTE': {
          const { id, path, color, strokeWeight, strokeOpacity, fitBounds } = command.payload;
          setRoutes((prev) => ({
            ...prev,
            [id]: { id, path, color, strokeWeight, strokeOpacity, fitBounds },
          }));
          if (fitBounds) {
            fitSeqRef.current += 1;
            setFitBoundsRequest({
              id: fitSeqRef.current,
              points: path,
              padding: 48,
            });
          }
          break;
        }
        case 'CLEAR_ROUTE': {
          if (command.payload.id) {
            setRoutes((prev) => {
              if (!prev[command.payload.id!]) return prev;
              const next = { ...prev };
              delete next[command.payload.id!];
              return next;
            });
          } else {
            setRoutes({});
          }
          break;
        }
        case 'SET_RADIUS': {
          if (command.payload.radiusMeters <= 0) {
            setRadius(null);
            break;
          }
          const center = command.payload.center ?? restaurantRef.current?.position;
          if (!center) {
            emitEvent('MAP_ERROR', {
              code: 'MISSING_RADIUS_CENTER',
              message: 'SET_RADIUS requires a center coordinate or an existing restaurant marker.',
              recoverable: true,
              recommendedFallback: 'openstreetmap',
            });
            break;
          }
          setRadius({
            center,
            radiusMeters: command.payload.radiusMeters,
            color: command.payload.color,
            fillOpacity: command.payload.fillOpacity,
            strokeWeight: command.payload.strokeWeight,
          });
          break;
        }
        case 'FIT_BOUNDS': {
          fitSeqRef.current += 1;
          setFitBoundsRequest({
            id: fitSeqRef.current,
            bounds: command.payload.bounds,
            points: command.payload.points,
            padding: command.payload.padding,
          });
          break;
        }
        case 'ENABLE_LOCATION_PICKER': {
          setPickerEnabled(command.payload.enabled);
          setPickerDraggable(command.payload.draggable);
          setPickerEmitOnTap(command.payload.emitOnTap);
          if (command.payload.enabled) {
            setCustomer((prev) =>
              prev ? { ...prev, draggable: command.payload.draggable } : prev
            );
          }
          break;
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [allowedOrigins, emitEvent, onVerifiedOrigin]);

  // Cleanup live GPS watch on unmount.
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const stopGps = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsActive(false);
    setGpsPending(false);
  }, []);

  const handleToggleGps = useCallback(() => {
    if (gpsActive || gpsPending) {
      stopGps();
      return;
    }
    if (!('geolocation' in navigator)) {
      emitEvent('MAP_ERROR', {
        code: 'GPS_UNSUPPORTED',
        message: 'Browser geolocation is not supported on this device.',
        recoverable: true,
        recommendedFallback: 'openstreetmap',
      });
      return;
    }

    setGpsPending(true);
    let sentInitial = false;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const coords: Coordinates = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setLiveLocation({
          coords,
          accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
          timestamp: pos.timestamp,
        });
        setGpsPending(false);
        setGpsActive(true);
        if (!sentInitial) {
          sentInitial = true;
          cmdSeqRef.current += 1;
          setCameraCommand({ id: cmdSeqRef.current, center: coords, zoom: 15 });
          if (pickerEnabled) {
            setCustomer({
              position: coords,
              label: 'Delivery location',
              draggable: pickerDraggable,
            });
            emitEvent('LOCATION_SELECTED', {
              lat: coords.lat,
              lng: coords.lng,
              source: 'gps',
            });
          }
        }
      },
      (err) => {
        stopGps();
        emitEvent('MAP_ERROR', {
          code: 'GPS_ERROR',
          message: err.message || 'Unable to read live GPS location.',
          recoverable: true,
          recommendedFallback: 'openstreetmap',
        });
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
  }, [gpsActive, gpsPending, stopGps, pickerEnabled, pickerDraggable, emitEvent]);

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      if (!pickerEnabled || !pickerEmitOnTap) return;
      const latLng = ev.detail.latLng;
      if (!latLng) return;
      const coords = { lat: latLng.lat, lng: latLng.lng };
      setCustomer((prev) => ({
        position: coords,
        label: prev?.label ?? 'Delivery location',
        draggable: pickerDraggable,
      }));
      emitEvent('LOCATION_SELECTED', {
        lat: coords.lat,
        lng: coords.lng,
        source: 'click',
      });
    },
    [pickerEnabled, pickerEmitOnTap, pickerDraggable, emitEvent]
  );

  const handleCustomerDragEnd = useCallback(
    (ev: google.maps.MapMouseEvent) => {
      const latLng = ev.latLng;
      if (!latLng) return;
      const coords = { lat: latLng.lat(), lng: latLng.lng() };
      setCustomer((prev) =>
        prev
          ? { ...prev, position: coords }
          : { position: coords, label: 'Delivery location', draggable: true }
      );
      emitEvent('LOCATION_SELECTED', {
        lat: coords.lat,
        lng: coords.lng,
        source: 'drag',
      });
    },
    [emitEvent]
  );

  const handleMapReady = useCallback(() => {
    emitEvent('MAP_READY', {
      provider: 'google',
      overlay: restaurantOverlay ? 'restaurant' : 'atlas',
      version: '1.0.0',
    });
  }, [emitEvent]);

  if (terminalError) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#F6F8F7] p-6 text-center">
        <div className="max-w-sm rounded-xl border border-[#E2E8E5] bg-white p-5">
          <AlertTriangle className="mx-auto h-6 w-6 text-amber-600" />
          <p className="mt-2.5 text-sm font-semibold text-[#14211D]">Map unavailable</p>
          <p className="mt-1 text-xs leading-relaxed text-[#52635D]">{terminalError.message}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative h-screen w-screen overflow-hidden ${pickerEnabled ? 'cursor-crosshair' : ''}`}>
      <GoogleMap
        mapId={restaurantOverlay ? undefined : mapId}
        styles={restaurantOverlay ? (standard ? [] : nightStyles) : undefined}
        reuseMaps
        defaultCenter={KERALA_CENTER}
        defaultZoom={11}
        gestureHandling={restaurantOverlay ? 'none' : 'greedy'}
        isFractionalZoomEnabled={restaurantOverlay ? true : undefined}
        keyboardShortcuts={!restaurantOverlay}
        disableDefaultUI
        clickableIcons={!restaurantOverlay && !pickerEnabled}
        onClick={handleMapClick}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="h-full w-full"
      >
        <EmbedMapOverlays
          routes={routes}
          radius={radius}
          liveLocation={liveLocation}
          cameraCommand={cameraCommand}
          fitBoundsRequest={fitBoundsRequest}
          restaurant={restaurant}
          customer={customer}
          riders={riders}
          onReady={handleMapReady}
        />

        {!restaurantOverlay && restaurant && (
          <AdvancedMarker position={restaurant.position} title={restaurant.label} zIndex={50}>
            <div className="flex flex-col items-center">
              <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#0F5C4D] text-white shadow-md">
                <Store className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="mt-0.5 max-w-[140px] truncate rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-[#14211D] shadow-sm">
                {restaurant.label}
              </span>
            </div>
          </AdvancedMarker>
        )}

        {!restaurantOverlay && customer && (
          <AdvancedMarker
            position={customer.position}
            title={customer.label}
            draggable={customer.draggable}
            onDragEnd={handleCustomerDragEnd}
            zIndex={60}
          >
            <div className="flex flex-col items-center">
              <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#C2410C] text-white shadow-md">
                <UserRound className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="mt-0.5 max-w-[140px] truncate rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-[#14211D] shadow-sm">
                {customer.label}
              </span>
            </div>
          </AdvancedMarker>
        )}

        {!restaurantOverlay && Object.values(riders).map((rider) => (
          <AdvancedMarker
            key={rider.id}
            position={rider.position}
            title={rider.label}
            zIndex={55}
          >
            <div className="flex flex-col items-center">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#1D4ED8] text-white shadow-md transition-transform duration-150"
                style={
                  rider.heading !== undefined
                    ? { transform: `rotate(${Math.round(rider.heading)}deg)` }
                    : undefined
                }
              >
                <Bike className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="mt-0.5 max-w-[110px] truncate rounded bg-[#14211D]/90 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-sm">
                {rider.label}
              </span>
            </div>
          </AdvancedMarker>
        ))}

        {liveLocation && (
          <AdvancedMarker position={liveLocation.coords} title="Live GPS location" zIndex={65}>
            <span className="block h-4 w-4 rounded-full border-2 border-white bg-[#2563EB] shadow-md" />
          </AdvancedMarker>
        )}

        {!restaurantOverlay && <EmbedZoomControls
          gpsActive={gpsActive}
          gpsPending={gpsPending}
          onToggleGps={handleToggleGps}
        />}
      </GoogleMap>

      {pickerEnabled && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 px-3">
          <div className="whitespace-nowrap rounded-lg border border-[#E2E8E5] bg-white/95 px-3 py-1.5 text-xs font-medium text-[#14211D] shadow-sm">
            Tap map or drag pin to select delivery location
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Full-viewport embedded map designed for iframe integration with
 * https://al-arabia-store.pages.dev. Initializes Google Maps once, minimizes
 * API calls, and communicates strictly over validated window.postMessage events.
 */
export function EmbeddedRestaurantMap({
  apiKey,
  mapId = DEFAULT_MAP_ID,
}: EmbeddedRestaurantMapProps) {
  const [terminalError, setTerminalError] = useState<TerminalErrorState | null>(null);
  const targetOriginRef = useRef<string>(DEFAULT_TRUSTED_PARENT_ORIGIN);
  const quotaReportedRef = useRef(false);

  // Lock target origin to validated referrer when hosted on a trusted parent origin.
  useEffect(() => {
    const allowedOrigins = getAllowedParentOrigins();
    if (document.referrer) {
      try {
        const refOrigin = new URL(document.referrer).origin;
        if (isOriginAllowed(refOrigin, allowedOrigins)) {
          targetOriginRef.current = refOrigin;
          return;
        }
      } catch {
        // Ignore invalid referrer URLs.
      }
    }
    if (import.meta.env.DEV && allowedOrigins.includes(window.location.origin)) {
      targetOriginRef.current = window.location.origin;
    }
  }, []);

  const emitEvent = useCallback((type: EmbedEventType, payload: Record<string, unknown>) => {
    postEmbedEvent(type, payload, targetOriginRef.current);
  }, []);

  const handleVerifiedOrigin = useCallback((origin: string) => {
    targetOriginRef.current = origin;
  }, []);

  const handleTerminalError = useCallback((err: TerminalErrorState) => {
    setTerminalError((prev) => prev ?? err);
  }, []);

  // Catch Tier-1 auth/quota signals once and notify parent so it can fall back to OSM.
  useEffect(() => {
    const handleQuota = (event: Event) => {
      const billing = event.type === 'gmp-billing-disabled';
      if (quotaReportedRef.current) return;
      quotaReportedRef.current = true;
      const err: TerminalErrorState = {
        eventType: 'AUTH_ERROR',
        code: billing ? 'BILLING_DISABLED' : 'QUOTA_EXCEEDED',
        message: 'Google Maps quota or authentication limit reached.',
      };
      setTerminalError(err);
      emitEvent('AUTH_ERROR', {
        code: err.code,
        message: err.message,
        recommendedFallback: 'openstreetmap',
      });
    };

    window.addEventListener('gmp-quota-exceeded', handleQuota);
    window.addEventListener('gmp-billing-disabled', handleQuota);
    return () => {
      window.removeEventListener('gmp-billing-disabled', handleQuota);
      window.removeEventListener('gmp-quota-exceeded', handleQuota);
    };
  }, [emitEvent]);

  // Missing API key guard (zero retries).
  useEffect(() => {
    if (!apiKey.trim()) {
      const err: TerminalErrorState = {
        eventType: 'AUTH_ERROR',
        code: 'MISSING_API_KEY',
        message: 'Google Maps API key is not configured for this deployment.',
      };
      setTerminalError(err);
      emitEvent('AUTH_ERROR', {
        code: err.code,
        message: err.message,
        recommendedFallback: 'openstreetmap',
      });
    }
  }, [apiKey, emitEvent]);

  if (!apiKey.trim()) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#F6F8F7] p-6 text-center">
        <div className="max-w-sm rounded-xl border border-[#E2E8E5] bg-white p-5">
          <AlertTriangle className="mx-auto h-6 w-6 text-amber-600" />
          <p className="mt-2.5 text-sm font-semibold text-[#14211D]">Map unavailable</p>
          <p className="mt-1 text-xs text-[#52635D]">
            Configure <code className="font-mono text-[11px]">VITE_GOOGLE_MAPS_API_KEY</code> to
            enable Google Maps.
          </p>
        </div>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} language="en" region="IN" libraries={['marker']}>
      <EmbeddedMapInner
        mapId={mapId}
        emitEvent={emitEvent}
        onVerifiedOrigin={handleVerifiedOrigin}
        onTerminalError={handleTerminalError}
        terminalError={terminalError}
      />
    </APIProvider>
  );
}
