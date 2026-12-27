import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Route,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  KERALA_DISTRICTS,
  MARKER_CATEGORY_META,
  formatCoords,
  parseCoordsInput,
} from '../data/keralaDistricts';
import type {
  ComputedRouteInfo,
  Coordinates,
  CustomMarkerItem,
  KeralaDistrict,
  KeralaRegion,
  LiveLocationState,
  MarkerCategory,
  PickMode,
} from '../types/keralaMap';

export type SidebarTab = 'route' | 'districts' | 'markers';

interface ControlSidebarProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  isMobileOpen: boolean;
  onMobileClose: () => void;

  startPoint: Coordinates | null;
  startLabel: string;
  destinationPoint: Coordinates | null;
  destinationLabel: string;
  onSetStart: (coords: Coordinates | null, label: string) => void;
  onSetDestination: (coords: Coordinates | null, label: string) => void;
  onSwapEndpoints: () => void;
  onClearRoute: () => void;
  onCalculateRoute: () => void;

  routeInfo: ComputedRouteInfo | null;
  routeLoading: boolean;
  routeError: string | null;

  pickMode: PickMode;
  onPickModeChange: (mode: PickMode) => void;

  liveLocation: LiveLocationState | null;
  gpsActive: boolean;
  gpsPending: boolean;
  gpsError: string | null;
  onToggleGps: () => void;
  onFocusLive: () => void;

  selectedDistrict: KeralaDistrict | null;
  showDistrictMarkers: boolean;
  onToggleDistrictMarkers: () => void;
  onSelectDistrict: (district: KeralaDistrict) => void;

  customMarkers: CustomMarkerItem[];
  onAddMarker: (marker: Omit<CustomMarkerItem, 'id' | 'createdAt'>) => void;
  onDeleteMarker: (id: string) => void;
  onClearMarkers: () => void;
  pendingMarkerCoords: Coordinates | null;
  onClearPendingMarkerCoords: () => void;
}

const REGIONS: Array<'All' | KeralaRegion> = ['All', 'North', 'Central', 'South'];
const CATEGORIES: MarkerCategory[] = ['landmark', 'stay', 'food', 'transit', 'custom'];

function formatManeuver(maneuver: string | null): string | null {
  if (!maneuver) return null;
  return maneuver
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function ControlSidebar({
  activeTab,
  onTabChange,
  isMobileOpen,
  onMobileClose,
  startPoint,
  startLabel,
  destinationPoint,
  destinationLabel,
  onSetStart,
  onSetDestination,
  onSwapEndpoints,
  onClearRoute,
  onCalculateRoute,
  routeInfo,
  routeLoading,
  routeError,
  pickMode,
  onPickModeChange,
  liveLocation,
  gpsActive,
  gpsPending,
  gpsError,
  onToggleGps,
  onFocusLive,
  selectedDistrict,
  showDistrictMarkers,
  onToggleDistrictMarkers,
  onSelectDistrict,
  customMarkers,
  onAddMarker,
  onDeleteMarker,
  onClearMarkers,
  pendingMarkerCoords,
  onClearPendingMarkerCoords,
}: ControlSidebarProps) {
  const [regionFilter, setRegionFilter] = useState<'All' | KeralaRegion>('All');
  const [districtSearch, setDistrictSearch] = useState('');
  const [stepsExpanded, setStepsExpanded] = useState(true);

  const [startCoordDraft, setStartCoordDraft] = useState('');
  const [destCoordDraft, setDestCoordDraft] = useState('');
  const [coordError, setCoordError] = useState<string | null>(null);

  const [markerLabel, setMarkerLabel] = useState('');
  const [markerCategory, setMarkerCategory] = useState<MarkerCategory>('landmark');
  const [markerNotes, setMarkerNotes] = useState('');
  const [markerCoordsText, setMarkerCoordsText] = useState('');
  const [markerFormError, setMarkerFormError] = useState<string | null>(null);

  const effectiveMarkerCoordsText = pendingMarkerCoords
    ? formatCoords(pendingMarkerCoords, 5)
    : markerCoordsText;

  const filteredDistricts = useMemo(() => {
    const q = districtSearch.trim().toLowerCase();
    return KERALA_DISTRICTS.filter((d) => {
      if (regionFilter !== 'All' && d.region !== regionFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.headquarters.toLowerCase().includes(q) ||
        d.region.toLowerCase().includes(q)
      );
    });
  }, [districtSearch, regionFilter]);

  const handleApplyStartCoord = () => {
    const parsed = parseCoordsInput(startCoordDraft);
    if (!parsed) {
      setCoordError('Enter start coordinates as "lat, lng" (e.g., 9.9816, 76.2999).');
      return;
    }
    setCoordError(null);
    onSetStart(parsed, `Custom (${formatCoords(parsed, 3)})`);
    setStartCoordDraft('');
  };

  const handleApplyDestCoord = () => {
    const parsed = parseCoordsInput(destCoordDraft);
    if (!parsed) {
      setCoordError('Enter destination coordinates as "lat, lng" (e.g., 8.5241, 76.9366).');
      return;
    }
    setCoordError(null);
    onSetDestination(parsed, `Custom (${formatCoords(parsed, 3)})`);
    setDestCoordDraft('');
  };

  const handleDistrictSelectEndpoint = (kind: 'start' | 'destination', districtId: string) => {
    if (!districtId) return;
    const district = KERALA_DISTRICTS.find((d) => d.id === districtId);
    if (!district) return;
    setCoordError(null);
    if (kind === 'start') {
      onSetStart(district.center, district.name);
    } else {
      onSetDestination(district.center, district.name);
    }
  };

  const handleSubmitMarker = (e: React.FormEvent) => {
    e.preventDefault();
    const label = markerLabel.trim();
    if (!label) {
      setMarkerFormError('Enter a name for the marker.');
      return;
    }
    const coords = pendingMarkerCoords ?? parseCoordsInput(markerCoordsText);
    if (!coords) {
      setMarkerFormError('Tap the map or enter coordinates as "lat, lng".');
      return;
    }
    setMarkerFormError(null);
    onAddMarker({
      label,
      category: markerCategory,
      position: coords,
      notes: markerNotes.trim() || undefined,
    });
    setMarkerLabel('');
    setMarkerNotes('');
    setMarkerCoordsText('');
    onClearPendingMarkerCoords();
    if (pickMode === 'marker') onPickModeChange('none');
  };

  const selectedStartDistrictId = useMemo(() => {
    if (!startPoint) return '';
    return KERALA_DISTRICTS.find((d) => d.name === startLabel)?.id ?? '';
  }, [startPoint, startLabel]);

  const selectedDestDistrictId = useMemo(() => {
    if (!destinationPoint) return '';
    return KERALA_DISTRICTS.find((d) => d.name === destinationLabel)?.id ?? '';
  }, [destinationPoint, destinationLabel]);

  return (
    <>
      {isMobileOpen && (
        <div
          aria-hidden="true"
          onClick={onMobileClose}
          className="fixed inset-0 z-30 bg-[#14211D]/30 backdrop-blur-[1px] lg:hidden"
        />
      )}

      <aside
        aria-label="Map controls"
        className={`fixed inset-x-0 bottom-0 z-40 flex max-h-[76vh] flex-col rounded-t-2xl border-t border-[#E2E8E5] bg-white shadow-xl transition-transform duration-200 ease-out lg:static lg:z-10 lg:h-full lg:max-h-none lg:w-[368px] lg:shrink-0 lg:translate-y-0 lg:rounded-none lg:border-t-0 lg:border-r lg:shadow-none ${
          isMobileOpen ? 'translate-y-0' : 'translate-y-full lg:translate-y-0'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8E5] px-4 py-3 lg:hidden">
          <span className="text-sm font-semibold text-[#14211D]">Map workspace</span>
          <button
            type="button"
            onClick={onMobileClose}
            aria-label="Close panel"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#52635D] hover:bg-[#F6F8F7] hover:text-[#14211D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-[#E2E8E5] px-4 py-3">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#F6F8F7] p-1">
            {(
              [
                { id: 'route', label: 'Directions' },
                { id: 'districts', label: 'Districts' },
                { id: 'markers', label: 'Markers' },
              ] as Array<{ id: SidebarTab; label: string }>
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`whitespace-nowrap rounded-md px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C4D] ${
                    active
                      ? 'bg-white text-[#14211D] shadow-sm'
                      : 'text-[#52635D] hover:text-[#14211D]'
                  }`}
                >
                  {tab.label}
                  {tab.id === 'markers' && customMarkers.length > 0 && (
                    <span className="ml-1 font-mono text-[11px] tabular-nums text-[#52635D]">
                      {customMarkers.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {activeTab === 'route' && (
            <div className="space-y-5">
              <div className="space-y-3">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="start-district"
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#14211D]"
                    >
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#0F5C4D] text-[10px] font-bold text-white">
                        A
                      </span>
                      Starting point
                    </label>
                    <button
                      type="button"
                      onClick={() => onPickModeChange(pickMode === 'start' ? 'none' : 'start')}
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                        pickMode === 'start'
                          ? 'bg-[#0F5C4D] text-white'
                          : 'text-[#0F5C4D] hover:bg-[#E6F2EF]'
                      }`}
                    >
                      <Crosshair className="h-3 w-3" />
                      {pickMode === 'start' ? 'Picking…' : 'Pick on map'}
                    </button>
                  </div>
                  <select
                    id="start-district"
                    value={selectedStartDistrictId}
                    onChange={(e) => handleDistrictSelectEndpoint('start', e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8E5] bg-white px-3 py-2 text-sm text-[#14211D] focus:border-[#0F5C4D] focus:outline-none"
                  >
                    <option value="">Choose a Kerala district…</option>
                    {KERALA_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.region})
                      </option>
                    ))}
                  </select>
                  <div className="mt-1.5 flex gap-1.5">
                    <input
                      type="text"
                      value={startCoordDraft}
                      onChange={(e) => setStartCoordDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleApplyStartCoord();
                      }}
                      placeholder={
                        startPoint ? formatCoords(startPoint, 4) : 'Or paste lat, lng'
                      }
                      aria-label="Start coordinates"
                      className="min-w-0 flex-1 rounded-lg border border-[#E2E8E5] bg-[#F6F8F7] px-3 py-1.5 font-mono text-xs tabular-nums text-[#14211D] placeholder:font-sans placeholder:text-[#52635D]/70 focus:border-[#0F5C4D] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyStartCoord}
                      className="whitespace-nowrap rounded-lg border border-[#E2E8E5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#14211D] transition-colors hover:bg-[#F6F8F7]"
                    >
                      Set
                    </button>
                  </div>
                  {startPoint && (
                    <p className="mt-1 truncate text-xs text-[#52635D]">
                      {startLabel} ·{' '}
                      <span className="font-mono text-[11px] tabular-nums">
                        {formatCoords(startPoint, 4)}
                      </span>
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-y border-[#E2E8E5] py-2">
                  <button
                    type="button"
                    onClick={onSwapEndpoints}
                    disabled={!startPoint && !destinationPoint}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#52635D] transition-colors hover:bg-[#F6F8F7] hover:text-[#14211D] disabled:opacity-40"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    Swap points
                  </button>
                  <button
                    type="button"
                    onClick={onToggleGps}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                      gpsActive
                        ? 'bg-blue-50 text-[#2563EB]'
                        : 'text-[#2563EB] hover:bg-blue-50'
                    }`}
                  >
                    {gpsPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Navigation className="h-3.5 w-3.5" />
                    )}
                    {gpsActive ? 'Stop GPS' : 'Live GPS'}
                  </button>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="dest-district"
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#14211D]"
                    >
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#C2410C] text-[10px] font-bold text-white">
                        B
                      </span>
                      Destination
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onPickModeChange(pickMode === 'destination' ? 'none' : 'destination')
                      }
                      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                        pickMode === 'destination'
                          ? 'bg-[#C2410C] text-white'
                          : 'text-[#C2410C] hover:bg-orange-50'
                      }`}
                    >
                      <Crosshair className="h-3 w-3" />
                      {pickMode === 'destination' ? 'Picking…' : 'Pick on map'}
                    </button>
                  </div>
                  <select
                    id="dest-district"
                    value={selectedDestDistrictId}
                    onChange={(e) => handleDistrictSelectEndpoint('destination', e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8E5] bg-white px-3 py-2 text-sm text-[#14211D] focus:border-[#0F5C4D] focus:outline-none"
                  >
                    <option value="">Choose a Kerala district…</option>
                    {KERALA_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.region})
                      </option>
                    ))}
                  </select>
                  <div className="mt-1.5 flex gap-1.5">
                    <input
                      type="text"
                      value={destCoordDraft}
                      onChange={(e) => setDestCoordDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleApplyDestCoord();
                      }}
                      placeholder={
                        destinationPoint ? formatCoords(destinationPoint, 4) : 'Or paste lat, lng'
                      }
                      aria-label="Destination coordinates"
                      className="min-w-0 flex-1 rounded-lg border border-[#E2E8E5] bg-[#F6F8F7] px-3 py-1.5 font-mono text-xs tabular-nums text-[#14211D] placeholder:font-sans placeholder:text-[#52635D]/70 focus:border-[#0F5C4D] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyDestCoord}
                      className="whitespace-nowrap rounded-lg border border-[#E2E8E5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#14211D] transition-colors hover:bg-[#F6F8F7]"
                    >
                      Set
                    </button>
                  </div>
                  {destinationPoint && (
                    <p className="mt-1 truncate text-xs text-[#52635D]">
                      {destinationLabel} ·{' '}
                      <span className="font-mono text-[11px] tabular-nums">
                        {formatCoords(destinationPoint, 4)}
                      </span>
                    </p>
                  )}
                </div>

                {coordError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {coordError}
                  </p>
                )}

                {gpsError && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    {gpsError}
                  </p>
                )}

                {liveLocation && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8E5] bg-[#F6F8F7] px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#14211D]">GPS location active</p>
                      <p className="truncate font-mono text-[11px] tabular-nums text-[#52635D]">
                        {formatCoords(liveLocation.coords, 4)}
                        {liveLocation.accuracyMeters != null
                          ? ` · ±${Math.round(liveLocation.accuracyMeters)} m`
                          : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={onFocusLive}
                        className="rounded px-2 py-1 text-[11px] font-medium text-[#2563EB] hover:bg-white"
                      >
                        Center
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetStart(liveLocation.coords, 'My GPS location')}
                        className="rounded bg-[#0F5C4D] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#0B463B]"
                      >
                        Use start
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onCalculateRoute}
                    disabled={!startPoint || !destinationPoint || routeLoading}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F5C4D] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0B463B] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {routeLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Route className="h-4 w-4" />
                    )}
                    {routeLoading ? 'Calculating…' : 'Driving directions'}
                  </button>
                  {(startPoint || destinationPoint) && (
                    <button
                      type="button"
                      onClick={onClearRoute}
                      className="rounded-lg border border-[#E2E8E5] bg-white px-3 py-2.5 text-xs font-medium text-[#52635D] transition-colors hover:bg-[#F6F8F7] hover:text-[#14211D]"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {routeError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                  {routeError}
                </div>
              )}

              {routeInfo && !routeLoading && (
                <div className="border-t border-[#E2E8E5] pt-4">
                  <div className="grid grid-cols-2 gap-3 pb-3">
                    <div>
                      <p className="text-xs text-[#52635D]">Distance</p>
                      <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[#14211D]">
                        {routeInfo.distanceText}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#52635D]">Estimated drive</p>
                      <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[#0F5C4D]">
                        {routeInfo.durationText}
                      </p>
                    </div>
                  </div>
                  {routeInfo.description && (
                    <p className="mb-3 text-xs text-[#52635D]">Via {routeInfo.description}</p>
                  )}

                  {routeInfo.steps.length > 0 && (
                    <div className="border-t border-[#E2E8E5] pt-3">
                      <button
                        type="button"
                        onClick={() => setStepsExpanded((prev) => !prev)}
                        className="flex w-full items-center justify-between text-left text-xs font-semibold text-[#14211D]"
                      >
                        <span>Turn-by-turn directions ({routeInfo.steps.length})</span>
                        {stepsExpanded ? (
                          <ChevronUp className="h-4 w-4 text-[#52635D]" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-[#52635D]" />
                        )}
                      </button>
                      {stepsExpanded && (
                        <ol className="mt-2.5 divide-y divide-[#E2E8E5]">
                          {routeInfo.steps.map((step, index) => {
                            const maneuverLabel = formatManeuver(step.maneuver);
                            return (
                              <li key={`${index}-${step.distanceText}`} className="py-2.5">
                                <div className="flex items-start gap-2.5">
                                  <span className="mt-0.5 font-mono text-[11px] tabular-nums text-[#52635D]">
                                    {String(index + 1).padStart(2, '0')}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs leading-relaxed text-[#14211D]">
                                      {step.instructions}
                                    </p>
                                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#52635D]">
                                      {step.distanceText}
                                      {step.durationText ? ` · ${step.durationText}` : ''}
                                      {maneuverLabel ? ` · ${maneuverLabel}` : ''}
                                    </p>
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      )}
                    </div>
                  )}
                </div>
              )}

              {!routeInfo && !routeLoading && !routeError && (
                <div className="border-t border-[#E2E8E5] pt-4 text-xs leading-relaxed text-[#52635D]">
                  Select any two districts, paste coordinates, or tap points on the map to plot
                  driving directions across Kerala. Routes use the Essentials driving mode to
                  minimize API usage.
                </div>
              )}
            </div>
          )}

          {activeTab === 'districts' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#52635D]">14 administrative districts</p>
                <button
                  type="button"
                  onClick={onToggleDistrictMarkers}
                  className="text-xs font-medium text-[#0F5C4D] hover:underline"
                >
                  {showDistrictMarkers ? 'Hide pins' : 'Show pins'}
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#52635D]" />
                <input
                  type="search"
                  value={districtSearch}
                  onChange={(e) => setDistrictSearch(e.target.value)}
                  placeholder="Search district or headquarters"
                  aria-label="Search districts"
                  className="w-full rounded-lg border border-[#E2E8E5] bg-[#F6F8F7] py-2 pr-3 pl-9 text-sm text-[#14211D] placeholder:text-[#52635D]/70 focus:border-[#0F5C4D] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-[#F6F8F7] p-1">
                {REGIONS.map((region) => (
                  <button
                    key={region}
                    type="button"
                    onClick={() => setRegionFilter(region)}
                    className={`flex-1 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                      regionFilter === region
                        ? 'bg-white text-[#14211D] shadow-sm'
                        : 'text-[#52635D] hover:text-[#14211D]'
                    }`}
                  >
                    {region}
                  </button>
                ))}
              </div>

              <ul className="divide-y divide-[#E2E8E5]">
                {filteredDistricts.map((district) => {
                  const isActive = selectedDistrict?.id === district.id;
                  return (
                    <li key={district.id} className="py-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectDistrict(district)}
                          className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C4D]"
                        >
                          <p
                            className={`text-sm font-semibold ${
                              isActive ? 'text-[#0F5C4D]' : 'text-[#14211D]'
                            }`}
                          >
                            {district.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#52635D]">
                            {district.region} · HQ {district.headquarters}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#52635D]">
                            {formatCoords(district.center, 4)}
                          </p>
                        </button>
                        <div className="flex shrink-0 items-center gap-1 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onSetStart(district.center, district.name)}
                            className="rounded-md border border-[#E2E8E5] px-2 py-1 text-[11px] font-medium text-[#0F5C4D] transition-colors hover:bg-[#E6F2EF]"
                          >
                            Start
                          </button>
                          <button
                            type="button"
                            onClick={() => onSetDestination(district.center, district.name)}
                            className="rounded-md border border-[#E2E8E5] px-2 py-1 text-[11px] font-medium text-[#C2410C] transition-colors hover:bg-orange-50"
                          >
                            End
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
                {filteredDistricts.length === 0 && (
                  <li className="py-6 text-center text-xs text-[#52635D]">
                    No districts match “{districtSearch}”.
                  </li>
                )}
              </ul>
            </div>
          )}

          {activeTab === 'markers' && (
            <div className="space-y-5">
              <form onSubmit={handleSubmitMarker} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#14211D]">Add custom marker</h2>
                  <button
                    type="button"
                    onClick={() => onPickModeChange(pickMode === 'marker' ? 'none' : 'marker')}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                      pickMode === 'marker'
                        ? 'bg-[#0F5C4D] text-white'
                        : 'text-[#0F5C4D] hover:bg-[#E6F2EF]'
                    }`}
                  >
                    <Crosshair className="h-3 w-3" />
                    {pickMode === 'marker' ? 'Tap map now' : 'Pick on map'}
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="marker-label"
                    className="mb-1 block text-xs font-medium text-[#52635D]"
                  >
                    Label
                  </label>
                  <input
                    id="marker-label"
                    type="text"
                    value={markerLabel}
                    onChange={(e) => setMarkerLabel(e.target.value)}
                    placeholder="e.g., Fort Kochi Ferry Point"
                    className="w-full rounded-lg border border-[#E2E8E5] bg-white px-3 py-2 text-sm text-[#14211D] placeholder:text-[#52635D]/70 focus:border-[#0F5C4D] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="marker-category"
                      className="mb-1 block text-xs font-medium text-[#52635D]"
                    >
                      Category
                    </label>
                    <select
                      id="marker-category"
                      value={markerCategory}
                      onChange={(e) => setMarkerCategory(e.target.value as MarkerCategory)}
                      className="w-full rounded-lg border border-[#E2E8E5] bg-white px-2.5 py-2 text-sm text-[#14211D] focus:border-[#0F5C4D] focus:outline-none"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {MARKER_CATEGORY_META[cat].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="marker-coords"
                      className="mb-1 block text-xs font-medium text-[#52635D]"
                    >
                      Coordinates
                    </label>
                    <input
                      id="marker-coords"
                      type="text"
                      value={effectiveMarkerCoordsText}
                      onChange={(e) => {
                        if (pendingMarkerCoords) onClearPendingMarkerCoords();
                        setMarkerCoordsText(e.target.value);
                      }}
                      placeholder="9.96, 76.24"
                      className="w-full rounded-lg border border-[#E2E8E5] bg-[#F6F8F7] px-2.5 py-2 font-mono text-xs tabular-nums text-[#14211D] placeholder:font-sans placeholder:text-[#52635D]/70 focus:border-[#0F5C4D] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="marker-notes"
                    className="mb-1 block text-xs font-medium text-[#52635D]"
                  >
                    Notes (optional)
                  </label>
                  <textarea
                    id="marker-notes"
                    rows={2}
                    value={markerNotes}
                    onChange={(e) => setMarkerNotes(e.target.value)}
                    placeholder="Short reminder or landmark note"
                    className="w-full resize-none rounded-lg border border-[#E2E8E5] bg-white px-3 py-2 text-sm text-[#14211D] placeholder:text-[#52635D]/70 focus:border-[#0F5C4D] focus:outline-none"
                  />
                </div>

                {markerFormError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    {markerFormError}
                  </p>
                )}

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F5C4D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0B463B]"
                >
                  <Plus className="h-4 w-4" />
                  Save marker
                </button>
              </form>

              <div className="border-t border-[#E2E8E5] pt-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#14211D]">
                    Saved markers ({customMarkers.length})
                  </h3>
                  {customMarkers.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearMarkers}
                      className="text-xs font-medium text-[#52635D] hover:text-red-700"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {customMarkers.length === 0 ? (
                  <div className="py-5 text-center text-xs text-[#52635D]">
                    <MapPin className="mx-auto mb-2 h-5 w-5 text-[#52635D]/60" />
                    No custom markers yet. Tap “Pick on map” or enter coordinates above to save
                    your own pins locally.
                  </div>
                ) : (
                  <ul className="divide-y divide-[#E2E8E5]">
                    {customMarkers.map((item) => {
                      const meta = MARKER_CATEGORY_META[item.category];
                      return (
                        <li key={item.id} className="py-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: meta.background }}
                                />
                                <p className="truncate text-sm font-semibold text-[#14211D]">
                                  {item.label}
                                </p>
                              </div>
                              <p className="mt-0.5 text-xs text-[#52635D]">
                                {meta.label} ·{' '}
                                <span className="font-mono text-[11px] tabular-nums">
                                  {formatCoords(item.position, 4)}
                                </span>
                              </p>
                              {item.notes && (
                                <p className="mt-1 text-xs text-[#52635D]">{item.notes}</p>
                              )}
                              <div className="mt-2 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onSetStart(item.position, item.label)}
                                  className="rounded border border-[#E2E8E5] px-2 py-1 text-[11px] font-medium text-[#0F5C4D] hover:bg-[#E6F2EF]"
                                >
                                  Set start
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSetDestination(item.position, item.label)}
                                  className="rounded border border-[#E2E8E5] px-2 py-1 text-[11px] font-medium text-[#C2410C] hover:bg-orange-50"
                                >
                                  Set end
                                </button>
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={`Delete ${item.label}`}
                              onClick={() => onDeleteMarker(item.id)}
                              className="rounded-md p-1.5 text-[#52635D] transition-colors hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-[#E2E8E5] bg-[#F6F8F7] px-4 py-2.5 text-[11px] text-[#52635D]">
          Saved markers stay in browser storage. Driving routes use the Google Routes API.
        </div>
      </aside>
    </>
  );
}
