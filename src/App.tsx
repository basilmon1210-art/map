import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers, Map as MapIcon, Navigation, SlidersHorizontal } from 'lucide-react';
import {
  KERALA_DISTRICTS,
  KeralaMap,
  formatCoords,
  type ComputedRouteInfo,
  type Coordinates,
  type CustomMarkerItem,
  type KeralaDistrict,
  type LiveLocationState,
  type MapViewMode,
  type PickMode,
} from './components/KeralaMap';
import { ControlSidebar, type SidebarTab } from './components/ControlSidebar';
import { EmbeddedRestaurantMap } from './components/EmbeddedRestaurantMap';

const STORAGE_KEY_MARKERS = 'kerala_atlas_custom_markers_v1';
const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

const DEFAULT_START = KERALA_DISTRICTS.find((d) => d.id === 'ernakulam') ?? KERALA_DISTRICTS[0];
const DEFAULT_DEST =
  KERALA_DISTRICTS.find((d) => d.id === 'thiruvananthapuram') ?? KERALA_DISTRICTS[13];

function loadSavedMarkers(): CustomMarkerItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MARKERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomMarkerItem =>
        Boolean(item?.id) &&
        typeof item?.label === 'string' &&
        typeof item?.position?.lat === 'number' &&
        typeof item?.position?.lng === 'number'
    );
  } catch {
    return [];
  }
}

function StandaloneKeralaAtlas() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [mapView, setMapView] = useState<MapViewMode>('roadmap');
  const [activeTab, setActiveTab] = useState<SidebarTab>('route');
  const [isMobilePanelOpen, setIsMobilePanelOpen] = useState(false);

  const [startPoint, setStartPoint] = useState<Coordinates | null>(DEFAULT_START.center);
  const [startLabel, setStartLabel] = useState<string>(DEFAULT_START.name);
  const [destinationPoint, setDestinationPoint] = useState<Coordinates | null>(DEFAULT_DEST.center);
  const [destinationLabel, setDestinationLabel] = useState<string>(DEFAULT_DEST.name);
  const [routeRequestId, setRouteRequestId] = useState(0);

  const [routeInfo, setRouteInfo] = useState<ComputedRouteInfo | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const [showDistrictMarkers, setShowDistrictMarkers] = useState(true);
  const [selectedDistrict, setSelectedDistrict] = useState<KeralaDistrict | null>(null);
  const [districtFocusId, setDistrictFocusId] = useState(0);

  const [customMarkers, setCustomMarkers] = useState<CustomMarkerItem[]>(() => loadSavedMarkers());
  const [pendingMarkerCoords, setPendingMarkerCoords] = useState<Coordinates | null>(null);

  const [pickMode, setPickMode] = useState<PickMode>('none');

  const [liveLocation, setLiveLocation] = useState<LiveLocationState | null>(null);
  const [liveFocusId, setLiveFocusId] = useState(0);
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsPending, setGpsPending] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_MARKERS, JSON.stringify(customMarkers));
    } catch {
      // Ignore storage quota errors in restricted browsing contexts.
    }
  }, [customMarkers]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsActive(false);
    setGpsPending(false);
  }, []);

  const handleToggleGps = useCallback(() => {
    if (gpsActive || gpsPending) {
      stopGpsWatch();
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported in this browser.');
      return;
    }
    setGpsError(null);
    setGpsPending(true);
    let focusedOnce = false;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const next: LiveLocationState = {
          coords: {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          },
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? position.coords.accuracy
            : null,
          timestamp: position.timestamp,
        };
        setLiveLocation(next);
        setGpsPending(false);
        setGpsActive(true);
        setGpsError(null);
        if (!focusedOnce) {
          focusedOnce = true;
          setLiveFocusId((v) => v + 1);
        }
      },
      (err) => {
        stopGpsWatch();
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Location permission denied. Allow GPS access in your browser settings.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('Live GPS signal is currently unavailable.');
        } else {
          setGpsError('Timed out while retrieving your GPS location.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 15000,
      }
    );
  }, [gpsActive, gpsPending, stopGpsWatch]);

  const handleSetStart = useCallback((coords: Coordinates | null, label: string) => {
    setStartPoint(coords);
    setStartLabel(label);
    setPickMode('none');
    setActiveTab('route');
  }, []);

  const handleSetDestination = useCallback((coords: Coordinates | null, label: string) => {
    setDestinationPoint(coords);
    setDestinationLabel(label);
    setPickMode('none');
    setActiveTab('route');
  }, []);

  const handleSwapEndpoints = useCallback(() => {
    setStartPoint(destinationPoint);
    setStartLabel(destinationLabel);
    setDestinationPoint(startPoint);
    setDestinationLabel(startLabel);
  }, [startPoint, startLabel, destinationPoint, destinationLabel]);

  const handleClearRoute = useCallback(() => {
    setStartPoint(null);
    setStartLabel('');
    setDestinationPoint(null);
    setDestinationLabel('');
    setRouteInfo(null);
    setRouteError(null);
    setRouteRequestId(0);
    setPickMode('none');
  }, []);

  const handleMapClick = useCallback(
    (coords: Coordinates) => {
      if (pickMode === 'start') {
        setStartPoint(coords);
        setStartLabel(`Point (${formatCoords(coords, 3)})`);
        setPickMode('none');
        setActiveTab('route');
      } else if (pickMode === 'destination') {
        setDestinationPoint(coords);
        setDestinationLabel(`Point (${formatCoords(coords, 3)})`);
        setPickMode('none');
        setActiveTab('route');
      } else if (pickMode === 'marker') {
        setPendingMarkerCoords(coords);
        setPickMode('none');
        setActiveTab('markers');
        setIsMobilePanelOpen(true);
      }
    },
    [pickMode]
  );

  const handleSelectDistrict = useCallback((district: KeralaDistrict) => {
    setSelectedDistrict(district);
    setDistrictFocusId((v) => v + 1);
  }, []);

  const handleAddMarker = useCallback((draft: Omit<CustomMarkerItem, 'id' | 'createdAt'>) => {
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `marker-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setCustomMarkers((prev) => [
      {
        ...draft,
        id,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  }, []);

  const handleDeleteMarker = useCallback((markerId: string) => {
    setCustomMarkers((prev) => prev.filter((item) => item.id !== markerId));
  }, []);

  const handleClearMarkers = useCallback(() => {
    setCustomMarkers([]);
  }, []);

  const fitBoundsPadding = useMemo<google.maps.Padding>(
    () => ({ top: 56, right: 56, bottom: 72, left: 56 }),
    []
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F6F8F7] text-[#14211D]">
      {quotaExceeded && (
        <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E2E8E5] bg-white px-4 lg:px-5">
        <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-base font-bold tracking-tight text-[#14211D]">
          <MapIcon className="h-4.5 w-4.5 text-[#0F5C4D]" aria-hidden="true" />
          Kerala Atlas
        </span>

        <div
          role="group"
          aria-label="Map view mode"
          className="flex items-center gap-1 rounded-lg bg-[#F6F8F7] p-1"
        >
          {(
            [
              { id: 'roadmap', label: 'Road' },
              { id: 'hybrid', label: 'Satellite' },
            ] as Array<{ id: MapViewMode; label: string }>
          ).map((mode) => {
            const active =
              mode.id === 'hybrid'
                ? mapView === 'hybrid' || mapView === 'satellite'
                : mapView === 'roadmap';
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setMapView(mode.id)}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C4D] ${
                  active
                    ? 'bg-white text-[#14211D] shadow-sm'
                    : 'text-[#52635D] hover:text-[#14211D]'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleToggleGps}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C4D] ${
            gpsActive
              ? 'bg-[#2563EB] text-white hover:bg-blue-700'
              : 'border border-[#E2E8E5] bg-white text-[#14211D] hover:bg-[#F6F8F7]'
          }`}
        >
          <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">{gpsActive ? 'GPS On' : 'Live GPS'}</span>
        </button>
      </header>

      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <ControlSidebar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          isMobileOpen={isMobilePanelOpen}
          onMobileClose={() => setIsMobilePanelOpen(false)}
          startPoint={startPoint}
          startLabel={startLabel}
          destinationPoint={destinationPoint}
          destinationLabel={destinationLabel}
          onSetStart={handleSetStart}
          onSetDestination={handleSetDestination}
          onSwapEndpoints={handleSwapEndpoints}
          onClearRoute={handleClearRoute}
          onCalculateRoute={() => setRouteRequestId((v) => v + 1)}
          routeInfo={routeInfo}
          routeLoading={routeLoading}
          routeError={routeError}
          pickMode={pickMode}
          onPickModeChange={(mode) => {
            setPickMode(mode);
            if (mode !== 'none') setIsMobilePanelOpen(false);
          }}
          liveLocation={liveLocation}
          gpsActive={gpsActive}
          gpsPending={gpsPending}
          gpsError={gpsError}
          onToggleGps={handleToggleGps}
          onFocusLive={() => setLiveFocusId((v) => v + 1)}
          selectedDistrict={selectedDistrict}
          showDistrictMarkers={showDistrictMarkers}
          onToggleDistrictMarkers={() => setShowDistrictMarkers((prev) => !prev)}
          onSelectDistrict={(district) => {
            handleSelectDistrict(district);
            setIsMobilePanelOpen(false);
          }}
          customMarkers={customMarkers}
          onAddMarker={handleAddMarker}
          onDeleteMarker={handleDeleteMarker}
          onClearMarkers={handleClearMarkers}
          pendingMarkerCoords={pendingMarkerCoords}
          onClearPendingMarkerCoords={() => setPendingMarkerCoords(null)}
        />

        <section aria-label="Interactive Kerala map" className="relative min-h-0 min-w-0 flex-1">
          <KeralaMap
            apiKey={MAPS_API_KEY}
            mapView={mapView}
            startPoint={startPoint}
            startLabel={startLabel}
            destinationPoint={destinationPoint}
            destinationLabel={destinationLabel}
            routeRequestId={routeRequestId}
            customMarkers={customMarkers}
            showDistrictMarkers={showDistrictMarkers}
            selectedDistrict={selectedDistrict}
            districtFocusId={districtFocusId}
            liveLocation={liveLocation}
            liveFocusId={liveFocusId}
            pickMode={pickMode}
            fitBoundsPadding={fitBoundsPadding}
            onMapClick={handleMapClick}
            onSelectAsStart={handleSetStart}
            onSelectAsDestination={handleSetDestination}
            onDeleteMarker={handleDeleteMarker}
            onRouteComputed={setRouteInfo}
            onRouteLoadingChange={setRouteLoading}
            onRouteError={setRouteError}
            onDistrictSelect={handleSelectDistrict}
            className="h-full w-full"
          />

          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-20 flex items-center justify-between gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setIsMobilePanelOpen(true)}
              className="pointer-events-auto flex h-12 flex-1 items-center justify-between rounded-xl border border-[#E2E8E5] bg-white px-4 text-left shadow-md"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#14211D]">
                  {routeInfo
                    ? `${routeInfo.distanceText} · ${routeInfo.durationText}`
                    : 'Routes, 14 districts & markers'}
                </p>
                <p className="truncate text-[11px] text-[#52635D]">
                  {startLabel && destinationLabel
                    ? `${startLabel} to ${destinationLabel}`
                    : 'Tap to open map controls'}
                </p>
              </div>
              <SlidersHorizontal className="ml-3 h-4 w-4 shrink-0 text-[#0F5C4D]" />
            </button>
            <button
              type="button"
              onClick={() => setMapView((v) => (v === 'roadmap' ? 'hybrid' : 'roadmap'))}
              aria-label="Toggle satellite view"
              className="pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E2E8E5] bg-white text-[#14211D] shadow-md"
            >
              <Layers className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function App() {
  const isEmbedMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('embed') === 'true';
  }, []);

  // A dedicated restaurant build must never initialize the standalone map.
  if (import.meta.env.VITE_RESTAURANT_ONLY === 'true') {
    const parent = 'https://al-arabia-store.pages.dev';
    if (!isEmbedMode || window.parent === window || document.referrer !== parent + '/' ||
        new URLSearchParams(window.location.search).get('overlay') !== 'restaurant') {
      return <p>Open Live Map from the Al Arabia Mandhi management website.</p>;
    }
  }
  if (isEmbedMode) {
    return <EmbeddedRestaurantMap apiKey={MAPS_API_KEY} />;
  }

  return <StandaloneKeralaAtlas />;
}
