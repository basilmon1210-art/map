import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type { ComputedRouteInfo, Coordinates, RouteStepSummary } from '../../types/keralaMap';
import { formatDistance, formatDuration } from '../../data/keralaDistricts';

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

interface RouteRendererProps {
  origin: Coordinates | null;
  destination: Coordinates | null;
  routeRequestId?: number;
  fitBoundsPadding?: google.maps.Padding;
  onRouteComputed?: (info: ComputedRouteInfo | null) => void;
  onRouteLoadingChange?: (loading: boolean) => void;
  onRouteError?: (message: string | null) => void;
}

function isQuotaError(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err ?? '');
  return (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('QuotaExceeded') ||
    text.includes('OverQuota') ||
    text.includes('429')
  );
}

/**
 * Computes and renders driving directions using the modern Google Maps JS SDK
 * Routes library (`Route.computeRoutes`) rather than the legacy DirectionsService.
 * Uses `routingPreference: 'TRAFFIC_UNAWARE'` to remain in the lower-cost
 * Essentials SKU tier.
 */
export function RouteRenderer({
  origin,
  destination,
  routeRequestId = 0,
  fitBoundsPadding,
  onRouteComputed,
  onRouteLoadingChange,
  onRouteError,
}: RouteRendererProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);

  const onRouteComputedRef = useRef(onRouteComputed);
  const onRouteLoadingRef = useRef(onRouteLoadingChange);
  const onRouteErrorRef = useRef(onRouteError);
  const fitBoundsPaddingRef = useRef(fitBoundsPadding);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
    onRouteLoadingRef.current = onRouteLoadingChange;
    onRouteErrorRef.current = onRouteError;
    fitBoundsPaddingRef.current = fitBoundsPadding;
  });

  // Extract primitive coordinates so fresh object literals never retrigger requests.
  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;
  const destLat = destination?.lat ?? null;
  const destLng = destination?.lng ?? null;

  useEffect(() => {
    const clearPolylines = () => {
      polylinesRef.current.forEach((line) => line.setMap(null));
      polylinesRef.current = [];
    };

    if (
      routeRequestId <= 0 ||
      originLat === null ||
      originLng === null ||
      destLat === null ||
      destLng === null
    ) {
      clearPolylines();
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteLoadingRef.current?.(false);
      onRouteErrorRef.current?.(null);
      if (originLat === null || originLng === null || destLat === null || destLng === null) {
        onRouteComputedRef.current?.(null);
      }
      return;
    }

    if (!routesLib || !map) {
      clearPolylines();
      onRouteLoadingRef.current?.(false);
      return;
    }

    const requestKey = `${originLat.toFixed(6)},${originLng.toFixed(6)}->${destLat.toFixed(6)},${destLng.toFixed(6)}#${routeRequestId}`;

    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((line) => {
        if (line.getMap() !== map) {
          line.setMap(map);
        }
      });
      onRouteLoadingRef.current?.(false);
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      clearPolylines();
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: 'DRIVING',
        routingPreference: 'TRAFFIC_UNAWARE',
        language: 'en',
        region: 'IN',
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        fields: [
          'path',
          'distanceMeters',
          'durationMillis',
          'viewport',
          'localizedValues',
          'description',
          'legs',
        ],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteErrorRef.current?.(null);
    onRouteLoadingRef.current?.(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onRouteLoadingRef.current?.(false);

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onRouteComputedRef.current?.(null);
          onRouteErrorRef.current?.('No driving route found between these coordinates.');
          return;
        }

        // Render route polyline with clean casing effect via dual polylines.
        const mainLines = primaryRoute.createPolylines();
        const casingLines = primaryRoute.createPolylines();
        const rendered: google.maps.Polyline[] = [];

        casingLines.forEach((line) => {
          line.setOptions({
            strokeColor: '#FFFFFF',
            strokeOpacity: 0.92,
            strokeWeight: 9,
            zIndex: 10,
            clickable: false,
          });
          line.setMap(map);
          rendered.push(line);
        });

        mainLines.forEach((line) => {
          line.setOptions({
            strokeColor: '#0F5C4D',
            strokeOpacity: 1,
            strokeWeight: 5,
            zIndex: 11,
            clickable: false,
          });
          line.setMap(map);
          rendered.push(line);
        });

        polylinesRef.current = rendered;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, fitBoundsPaddingRef.current ?? 64);
        }

        const distanceMeters = primaryRoute.distanceMeters ?? 0;
        const durationMillis = primaryRoute.durationMillis ?? 0;
        const steps: RouteStepSummary[] = [];

        for (const leg of primaryRoute.legs ?? []) {
          for (const step of leg.steps ?? []) {
            if (!step.instructions) continue;
            steps.push({
              instructions: step.instructions,
              maneuver: step.maneuver ?? null,
              distanceText:
                step.localizedValues?.distance ?? formatDistance(step.distanceMeters ?? 0),
              durationText:
                step.localizedValues?.staticDuration ??
                formatDuration(step.staticDurationMillis ?? 0),
            });
          }
        }

        onRouteComputedRef.current?.({
          distanceMeters,
          durationMillis,
          distanceText: primaryRoute.localizedValues?.distance ?? formatDistance(distanceMeters),
          durationText: primaryRoute.localizedValues?.duration ?? formatDuration(durationMillis),
          description: primaryRoute.description ?? null,
          steps,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        // Latch failed key so errors never trigger automatic retry loops.
        lastFetchedKeyRef.current = requestKey;
        onRouteLoadingRef.current?.(false);
        onRouteComputedRef.current?.(null);

        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          onRouteErrorRef.current?.(
            'Unable to compute driving directions because the Maps quota limit was reached.'
          );
          return;
        }

        console.error('Error computing route:', err);
        onRouteErrorRef.current?.(
          'Unable to calculate driving directions. Try picking points closer to roads.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng, routeRequestId]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((line) => line.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
