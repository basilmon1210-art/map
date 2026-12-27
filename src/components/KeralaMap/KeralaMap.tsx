import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { Minus, Plus, Compass, AlertTriangle, Navigation, Trash2 } from 'lucide-react';
import {
  KERALA_BOUNDS,
  KERALA_CENTER,
  KERALA_DEFAULT_ZOOM,
  KERALA_DISTRICTS,
  MARKER_CATEGORY_META,
  formatCoords,
} from '../../data/keralaDistricts';
import type {
  Coordinates,
  CustomMarkerItem,
  KeralaDistrict,
  KeralaMapProps,
  LiveLocationState,
} from '../../types/keralaMap';
import { RouteRenderer } from './RouteRenderer';

const DEFAULT_MAP_ID = 'DEMO_MAP_ID';

interface ActiveInfoState {
  kind: 'district' | 'custom' | 'start' | 'destination' | 'live';
  id: string;
}

function DistrictMarkerItem({
  district,
  isSelected,
  isInfoOpen,
  onOpen,
  onClose,
  onSetStart,
  onSetDestination,
  onSelect,
}: {
  district: KeralaDistrict;
  isSelected: boolean;
  isInfoOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSetStart?: (coords: Coordinates, label: string) => void;
  onSetDestination?: (coords: Coordinates, label: string) => void;
  onSelect?: (district: KeralaDistrict) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={district.center}
        title={`${district.name} district`}
        zIndex={isSelected ? 40 : 20}
        onClick={() => {
          onOpen();
          onSelect?.(district);
        }}
      >
        <button
          type="button"
          className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow-sm transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C4D] ${
            isSelected
              ? 'border-[#083A30] bg-[#0F5C4D] text-white'
              : 'border-[#0F5C4D]/35 bg-white/95 text-[#14211D] hover:border-[#0F5C4D]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-[#0F5C4D]'}`}
          />
          <span className="whitespace-nowrap">{district.name}</span>
        </button>
      </AdvancedMarker>
      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={240} onCloseClick={onClose}>
          <div className="min-w-[190px] font-sans text-[#14211D]">
            <p className="text-[11px] font-medium text-[#52635D]">
              {district.region} Kerala · HQ {district.headquarters}
            </p>
            <h3 className="mt-0.5 text-sm font-semibold">{district.name}</h3>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-[#52635D]">
              {formatCoords(district.center)}
            </p>
            {(onSetStart || onSetDestination) && (
              <div className="mt-2.5 flex items-center gap-1.5">
                {onSetStart && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetStart(district.center, district.name);
                      onClose();
                    }}
                    className="flex-1 rounded-md border border-[#E2E8E5] bg-[#F6F8F7] px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] transition-colors hover:bg-[#E6F2EF]"
                  >
                    Set start
                  </button>
                )}
                {onSetDestination && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetDestination(district.center, district.name);
                      onClose();
                    }}
                    className="flex-1 rounded-md bg-[#0F5C4D] px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-[#0B463B]"
                  >
                    Set end
                  </button>
                )}
              </div>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function CustomPinMarker({
  item,
  isInfoOpen,
  onOpen,
  onClose,
  onSetStart,
  onSetDestination,
  onDelete,
}: {
  item: CustomMarkerItem;
  isInfoOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSetStart?: (coords: Coordinates, label: string) => void;
  onSetDestination?: (coords: Coordinates, label: string) => void;
  onDelete?: (id: string) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const meta = MARKER_CATEGORY_META[item.category];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={item.position}
        title={item.label}
        zIndex={35}
        onClick={onOpen}
      >
        <Pin
          background={meta.background}
          borderColor={meta.borderColor}
          glyphColor={meta.glyphColor}
          scale={0.95}
        />
      </AdvancedMarker>
      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={250} onCloseClick={onClose}>
          <div className="min-w-[200px] font-sans text-[#14211D]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium text-[#52635D]">{meta.label} marker</p>
                <h3 className="mt-0.5 text-sm font-semibold">{item.label}</h3>
              </div>
              {onDelete && (
                <button
                  type="button"
                  aria-label={`Delete ${item.label}`}
                  onClick={() => {
                    onDelete(item.id);
                    onClose();
                  }}
                  className="rounded-md p-1 text-[#52635D] transition-colors hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {item.notes && <p className="mt-1.5 text-xs text-[#52635D]">{item.notes}</p>}
            <p className="mt-1.5 font-mono text-[11px] tabular-nums text-[#52635D]">
              {formatCoords(item.position)}
            </p>
            {(onSetStart || onSetDestination) && (
              <div className="mt-2.5 flex items-center gap-1.5">
                {onSetStart && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetStart(item.position, item.label);
                      onClose();
                    }}
                    className="flex-1 rounded-md border border-[#E2E8E5] bg-[#F6F8F7] px-2.5 py-1.5 text-[11px] font-medium text-[#0F5C4D] transition-colors hover:bg-[#E6F2EF]"
                  >
                    Set start
                  </button>
                )}
                {onSetDestination && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetDestination(item.position, item.label);
                      onClose();
                    }}
                    className="flex-1 rounded-md bg-[#0F5C4D] px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-[#0B463B]"
                  >
                    Set end
                  </button>
                )}
              </div>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function EndpointMarker({
  kind,
  position,
  label,
  isInfoOpen,
  onOpen,
  onClose,
}: {
  kind: 'start' | 'destination';
  position: Coordinates;
  label?: string;
  isInfoOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isStart = kind === 'start';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={label ?? (isStart ? 'Start location' : 'Destination location')}
        zIndex={60}
        onClick={onOpen}
      >
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-md ${
            isStart ? 'bg-[#0F5C4D]' : 'bg-[#C2410C]'
          }`}
        >
          {isStart ? 'A' : 'B'}
        </div>
      </AdvancedMarker>
      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={220} onCloseClick={onClose}>
          <div className="font-sans text-[#14211D]">
            <p className="text-[11px] font-medium text-[#52635D]">
              {isStart ? 'Starting point' : 'Destination'}
            </p>
            <h3 className="mt-0.5 text-sm font-semibold">
              {label || (isStart ? 'Start coordinate' : 'Destination coordinate')}
            </h3>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-[#52635D]">
              {formatCoords(position, 5)}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function LiveGpsOverlay({
  liveLocation,
  isInfoOpen,
  onOpen,
  onClose,
  onUseAsStart,
}: {
  liveLocation: LiveLocationState;
  isInfoOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onUseAsStart?: (coords: Coordinates, label: string) => void;
}) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);
  const [markerRef, marker] = useAdvancedMarkerRef();

  const lat = liveLocation.coords.lat;
  const lng = liveLocation.coords.lng;
  const accuracy = liveLocation.accuracyMeters ?? 0;

  useEffect(() => {
    if (!map) return;

    if (accuracy > 0) {
      if (!circleRef.current) {
        circleRef.current = new google.maps.Circle({
          map,
          center: { lat, lng },
          radius: Math.min(accuracy, 5000),
          fillColor: '#2563EB',
          fillOpacity: 0.14,
          strokeColor: '#2563EB',
          strokeOpacity: 0.45,
          strokeWeight: 1,
          clickable: false,
        });
      } else {
        circleRef.current.setCenter({ lat, lng });
        circleRef.current.setRadius(Math.min(accuracy, 5000));
        if (circleRef.current.getMap() !== map) {
          circleRef.current.setMap(map);
        }
      }
    } else if (circleRef.current) {
      circleRef.current.setMap(null);
    }
  }, [map, lat, lng, accuracy]);

  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, []);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={liveLocation.coords}
        title="Live GPS location"
        zIndex={70}
        onClick={onOpen}
      >
        <div className="relative flex h-6 w-6 items-center justify-center">
          <span className="h-4 w-4 rounded-full border-2 border-white bg-[#2563EB] shadow-md" />
        </div>
      </AdvancedMarker>
      {isInfoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={230} onCloseClick={onClose}>
          <div className="font-sans text-[#14211D]">
            <p className="text-[11px] font-medium text-[#2563EB]">Live GPS position</p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-[#14211D]">
              {formatCoords(liveLocation.coords, 5)}
            </p>
            {liveLocation.accuracyMeters != null && (
              <p className="mt-0.5 text-[11px] text-[#52635D]">
                Accuracy ±{Math.round(liveLocation.accuracyMeters)} m
              </p>
            )}
            {onUseAsStart && (
              <button
                type="button"
                onClick={() => {
                  onUseAsStart(liveLocation.coords, 'My GPS location');
                  onClose();
                }}
                className="mt-2.5 w-full rounded-md bg-[#0F5C4D] px-2.5 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-[#0B463B]"
              >
                Use as route start
              </button>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapViewportController({
  selectedDistrict,
  districtFocusId,
  resetViewId,
  liveLocation,
  liveFocusId,
}: {
  selectedDistrict?: KeralaDistrict | null;
  districtFocusId?: number;
  resetViewId?: number;
  liveLocation?: LiveLocationState | null;
  liveFocusId?: number;
}) {
  const map = useMap();
  const lastDistrictKeyRef = useRef<string | null>(null);
  const lastResetRef = useRef<number>(0);
  const lastLiveFocusRef = useRef<number>(0);

  useEffect(() => {
    if (!map || !selectedDistrict) return;
    const key = `${selectedDistrict.id}:${districtFocusId ?? 0}`;
    if (lastDistrictKeyRef.current === key) return;
    lastDistrictKeyRef.current = key;
    map.panTo(selectedDistrict.center);
    map.setZoom(selectedDistrict.zoom);
  }, [map, selectedDistrict, districtFocusId]);

  useEffect(() => {
    if (!map || !resetViewId || resetViewId === lastResetRef.current) return;
    lastResetRef.current = resetViewId;
    map.fitBounds(KERALA_BOUNDS, 24);
  }, [map, resetViewId]);

  useEffect(() => {
    if (!map || !liveLocation || !liveFocusId || liveFocusId === lastLiveFocusRef.current) return;
    lastLiveFocusRef.current = liveFocusId;
    map.panTo(liveLocation.coords);
    map.setZoom(13);
  }, [map, liveLocation, liveFocusId]);

  return null;
}

function MapControlsOverlay({
  onResetKerala,
  hasLiveLocation,
  onFocusLive,
}: {
  onResetKerala: () => void;
  hasLiveLocation: boolean;
  onFocusLive: () => void;
}) {
  const map = useMap();

  return (
    <div className="pointer-events-auto absolute right-3 bottom-20 z-10 flex flex-col gap-1.5 sm:right-4 sm:bottom-6">
      {hasLiveLocation && (
        <button
          type="button"
          onClick={onFocusLive}
          title="Center on live GPS location"
          aria-label="Center on live GPS location"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8E5] bg-white text-[#2563EB] shadow-sm transition-colors hover:bg-[#F6F8F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
        >
          <Navigation className="h-4 w-4" />
        </button>
      )}
      <button
        type="button"
        onClick={onResetKerala}
        title="Fit all of Kerala"
        aria-label="Fit all of Kerala"
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8E5] bg-white text-[#14211D] shadow-sm transition-colors hover:bg-[#F6F8F7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C4D]"
      >
        <Compass className="h-4 w-4" />
      </button>
      <div className="flex flex-col overflow-hidden rounded-lg border border-[#E2E8E5] bg-white shadow-sm">
        <button
          type="button"
          onClick={() => map?.setZoom((map.getZoom() ?? KERALA_DEFAULT_ZOOM) + 1)}
          title="Zoom in"
          aria-label="Zoom in"
          className="flex h-10 w-10 items-center justify-center border-b border-[#E2E8E5] text-[#14211D] transition-colors hover:bg-[#F6F8F7] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0F5C4D]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => map?.setZoom((map.getZoom() ?? KERALA_DEFAULT_ZOOM) - 1)}
          title="Zoom out"
          aria-label="Zoom out"
          className="flex h-10 w-10 items-center justify-center text-[#14211D] transition-colors hover:bg-[#F6F8F7] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0F5C4D]"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function KeralaMapCanvas(props: Omit<KeralaMapProps, 'apiKey'>) {
  const {
    mapId = DEFAULT_MAP_ID,
    mapView = 'roadmap',
    startPoint = null,
    startLabel,
    destinationPoint = null,
    destinationLabel,
    routeRequestId = 0,
    customMarkers = [],
    showDistrictMarkers = true,
    selectedDistrict = null,
    districtFocusId = 0,
    resetViewId = 0,
    liveLocation = null,
    liveFocusId = 0,
    pickMode = 'none',
    fitBoundsPadding,
    onMapClick,
    onSelectAsStart,
    onSelectAsDestination,
    onDeleteMarker,
    onRouteComputed,
    onRouteLoadingChange,
    onRouteError,
    onDistrictSelect,
  } = props;

  const status = useApiLoadingStatus();
  const [activeInfo, setActiveInfo] = useState<ActiveInfoState | null>(null);
  const [localResetId, setLocalResetId] = useState(0);
  const [localLiveFocusId, setLocalLiveFocusId] = useState(0);

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      const latLng = ev.detail.latLng;
      if (!latLng) return;
      if (pickMode !== 'none') {
        onMapClick?.({ lat: latLng.lat, lng: latLng.lng });
      } else {
        setActiveInfo(null);
        onMapClick?.({ lat: latLng.lat, lng: latLng.lng });
      }
    },
    [onMapClick, pickMode]
  );

  if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#F6F8F7] p-6 text-center">
        <div className="max-w-md rounded-xl border border-[#E2E8E5] bg-white p-6">
          <AlertTriangle className="mx-auto h-6 w-6 text-amber-600" />
          <h2 className="mt-3 text-base font-semibold text-[#14211D]">
            Google Maps could not load
          </h2>
          <p className="mt-1.5 text-sm text-[#52635D]">
            Verify that your <code className="font-mono text-xs">VITE_GOOGLE_MAPS_API_KEY</code> is
            active, allows this origin, and has Maps JavaScript API and Routes API enabled.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative h-full w-full ${pickMode !== 'none' ? 'cursor-crosshair' : ''}`}
    >
      <GoogleMap
        mapId={mapId}
        reuseMaps
        defaultCenter={KERALA_CENTER}
        defaultZoom={KERALA_DEFAULT_ZOOM}
        mapTypeId={mapView}
        gestureHandling="greedy"
        disableDefaultUI
        clickableIcons={pickMode === 'none'}
        onClick={handleMapClick}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="h-full w-full"
      >
        <MapViewportController
          selectedDistrict={selectedDistrict}
          districtFocusId={districtFocusId}
          resetViewId={resetViewId + localResetId}
          liveLocation={liveLocation}
          liveFocusId={liveFocusId + localLiveFocusId}
        />

        <RouteRenderer
          origin={startPoint}
          destination={destinationPoint}
          routeRequestId={routeRequestId}
          fitBoundsPadding={fitBoundsPadding}
          onRouteComputed={onRouteComputed}
          onRouteLoadingChange={onRouteLoadingChange}
          onRouteError={onRouteError}
        />

        {showDistrictMarkers &&
          KERALA_DISTRICTS.map((district) => (
            <DistrictMarkerItem
              key={district.id}
              district={district}
              isSelected={selectedDistrict?.id === district.id}
              isInfoOpen={activeInfo?.kind === 'district' && activeInfo.id === district.id}
              onOpen={() => setActiveInfo({ kind: 'district', id: district.id })}
              onClose={() => setActiveInfo(null)}
              onSetStart={onSelectAsStart}
              onSetDestination={onSelectAsDestination}
              onSelect={onDistrictSelect}
            />
          ))}

        {customMarkers.map((item) => (
          <CustomPinMarker
            key={item.id}
            item={item}
            isInfoOpen={activeInfo?.kind === 'custom' && activeInfo.id === item.id}
            onOpen={() => setActiveInfo({ kind: 'custom', id: item.id })}
            onClose={() => setActiveInfo(null)}
            onSetStart={onSelectAsStart}
            onSetDestination={onSelectAsDestination}
            onDelete={onDeleteMarker}
          />
        ))}

        {startPoint && (
          <EndpointMarker
            kind="start"
            position={startPoint}
            label={startLabel}
            isInfoOpen={activeInfo?.kind === 'start'}
            onOpen={() => setActiveInfo({ kind: 'start', id: 'start' })}
            onClose={() => setActiveInfo(null)}
          />
        )}

        {destinationPoint && (
          <EndpointMarker
            kind="destination"
            position={destinationPoint}
            label={destinationLabel}
            isInfoOpen={activeInfo?.kind === 'destination'}
            onOpen={() => setActiveInfo({ kind: 'destination', id: 'destination' })}
            onClose={() => setActiveInfo(null)}
          />
        )}

        {liveLocation && (
          <LiveGpsOverlay
            liveLocation={liveLocation}
            isInfoOpen={activeInfo?.kind === 'live'}
            onOpen={() => setActiveInfo({ kind: 'live', id: 'live' })}
            onClose={() => setActiveInfo(null)}
            onUseAsStart={onSelectAsStart}
          />
        )}

        <MapControlsOverlay
          onResetKerala={() => setLocalResetId((v) => v + 1)}
          hasLiveLocation={Boolean(liveLocation)}
          onFocusLive={() => setLocalLiveFocusId((v) => v + 1)}
        />
      </GoogleMap>

      {pickMode !== 'none' && (
        <div className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2">
          <div className="rounded-lg border border-[#0F5C4D]/25 bg-white/95 px-3.5 py-2 text-xs font-medium text-[#14211D] shadow-sm backdrop-blur">
            {pickMode === 'start' && 'Tap anywhere on the map to set the starting point'}
            {pickMode === 'destination' && 'Tap anywhere on the map to set the destination'}
            {pickMode === 'marker' && 'Tap anywhere on the map to place a custom marker'}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Reusable interactive Google Maps component centered on Kerala, India.
 * Supports all 14 districts, start/destination selection, driving directions
 * via the modern Routes API, live GPS overlay, custom markers, and road/satellite views.
 *
 * Pass `apiKey` to render standalone, or omit `apiKey` when your app already
 * wraps its tree with `<APIProvider>`.
 */
export function KeralaMap({ apiKey, className = 'h-full w-full', ...rest }: KeralaMapProps) {
  if (apiKey !== undefined) {
    if (!apiKey.trim()) {
      return (
        <div
          className={`flex items-center justify-center bg-[#F6F8F7] p-6 text-center ${className}`}
        >
          <div className="max-w-md rounded-xl border border-[#E2E8E5] bg-white p-6">
            <AlertTriangle className="mx-auto h-6 w-6 text-amber-600" />
            <h2 className="mt-3 text-base font-semibold text-[#14211D]">
              Google Maps API key required
            </h2>
            <p className="mt-1.5 text-sm text-[#52635D]">
              Set <code className="font-mono text-xs">VITE_GOOGLE_MAPS_API_KEY</code> in your
              environment or pass the <code className="font-mono text-xs">apiKey</code> prop to{' '}
              <code className="font-mono text-xs">&lt;KeralaMap /&gt;</code>.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className={className}>
        <APIProvider apiKey={apiKey} language="en" region="IN" libraries={['marker', 'routes']}>
          <KeralaMapCanvas {...rest} />
        </APIProvider>
      </div>
    );
  }

  return (
    <div className={className}>
      <KeralaMapCanvas {...rest} />
    </div>
  );
}
