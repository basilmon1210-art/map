import {
  DEFAULT_TRUSTED_PARENT_ORIGIN,
  EMBED_MESSAGE_SOURCE,
  type EmbedBoundsLiteral,
  type EmbedEventEnvelope,
  type EmbedEventType,
  type ParsedEmbedCommand,
} from '../types/embed';
import type { Coordinates } from '../types/keralaMap';

const MAX_ROUTE_POINTS = 5000;
const MAX_FIT_POINTS = 500;
const MAX_RADIUS_METERS = 500_000;
const MAX_LABEL_LENGTH = 80;
const MAX_ID_LENGTH = 64;
const SAFE_COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return null;
}

function sanitizeText(value: unknown, fallback: string, maxLen = MAX_LABEL_LENGTH): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function sanitizeOptionalText(value: unknown, maxLen = MAX_LABEL_LENGTH): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function sanitizeId(value: unknown, fallback = 'default'): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value).slice(0, MAX_ID_LENGTH);
  }
  if (typeof value !== 'string') return fallback === '' ? null : fallback;
  const cleaned = value.trim().slice(0, MAX_ID_LENGTH);
  if (!cleaned) return fallback === '' ? null : fallback;
  return cleaned;
}

function sanitizeColor(value: unknown, fallback: string): string {
  if (typeof value === 'string' && SAFE_COLOR_PATTERN.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

export function isValidLatLng(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  const nLat = toFiniteNumber(lat);
  const nLng = toFiniteNumber(lng);
  if (nLat === null || nLng === null) return null;
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return null;
  return { lat: nLat, lng: nLng };
}

function parseCoordinateItem(item: unknown): Coordinates | null {
  if (Array.isArray(item) && item.length >= 2) {
    return isValidLatLng(item[0], item[1]);
  }
  if (isRecord(item)) {
    return isValidLatLng(item.lat ?? item.latitude, item.lng ?? item.longitude);
  }
  return null;
}

function parseBounds(value: unknown): EmbedBoundsLiteral | null {
  if (!isRecord(value)) return null;
  const north = toFiniteNumber(value.north);
  const south = toFiniteNumber(value.south);
  const east = toFiniteNumber(value.east);
  const west = toFiniteNumber(value.west);
  if (north === null || south === null || east === null || west === null) return null;
  if (north < -90 || north > 90 || south < -90 || south > 90) return null;
  if (east < -180 || east > 180 || west < -180 || west > 180) return null;
  if (south > north) return null;
  return { north, south, east, west };
}

/**
 * Resolves the allowlist of trusted parent origins.
 * Always includes https://al-arabia-store.pages.dev and any comma-separated origins
 * configured in VITE_ALLOWED_PARENT_ORIGINS. In dev mode, also allows same-origin
 * testing (e.g., /integration-test.html).
 */
export function getAllowedParentOrigins(): string[] {
  const origins = new Set<string>([DEFAULT_TRUSTED_PARENT_ORIGIN]);
  const envRaw = import.meta.env.VITE_ALLOWED_PARENT_ORIGINS as string | undefined;

  if (envRaw) {
    for (const entry of envRaw.split(',')) {
      const candidate = entry.trim();
      if (!candidate || candidate === '*') continue;
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          origins.add(parsed.origin);
        }
      } catch {
        // Ignore malformed configured origins.
      }
    }
  }

  if (import.meta.env.DEV && typeof window !== 'undefined' && window.location.origin) {
    origins.add(window.location.origin);
  }

  return Array.from(origins);
}

export function isOriginAllowed(origin: string, allowedOrigins: string[]): boolean {
  if (!origin || origin === 'null') return false;
  return allowedOrigins.includes(origin);
}

export type ParseCommandResult =
  | { ok: true; command: ParsedEmbedCommand }
  | { ok: false; error: string; isRouteError?: boolean };

/**
 * Validates and normalizes an incoming postMessage payload.
 * Accepts either `{ type, payload: { ... } }` or flat `{ type, ... }`.
 */
export function parseEmbedCommand(data: unknown): ParseCommandResult | null {
  if (!isRecord(data) || typeof data.type !== 'string') {
    return null;
  }

  const type = data.type.trim().toUpperCase();
  const body = isRecord(data.payload) ? data.payload : data;

  switch (type) {
    case 'SET_CENTER': {
      const coords = isValidLatLng(body.lat ?? body.latitude, body.lng ?? body.longitude);
      if (!coords) {
        return { ok: false, error: 'SET_CENTER requires finite lat (-90..90) and lng (-180..180).' };
      }
      const zoomRaw = toFiniteNumber(body.zoom);
      const zoom =
        zoomRaw !== null ? Math.min(21, Math.max(1, Math.round(zoomRaw))) : undefined;
      return { ok: true, command: { type: 'SET_CENTER', payload: { ...coords, zoom } } };
    }

    case 'SET_RESTAURANT': {
      const coords = isValidLatLng(body.lat ?? body.latitude, body.lng ?? body.longitude);
      if (!coords) {
        return { ok: false, error: 'SET_RESTAURANT requires valid lat and lng coordinates.' };
      }
      return {
        ok: true,
        command: {
          type: 'SET_RESTAURANT',
          payload: {
            ...coords,
            label: sanitizeText(body.label ?? body.name, 'Al Arabia Mandhi'),
            address: sanitizeOptionalText(body.address, 160),
          },
        },
      };
    }

    case 'SET_CUSTOMER': {
      const coords = isValidLatLng(body.lat ?? body.latitude, body.lng ?? body.longitude);
      if (!coords) {
        return { ok: false, error: 'SET_CUSTOMER requires valid lat and lng coordinates.' };
      }
      return {
        ok: true,
        command: {
          type: 'SET_CUSTOMER',
          payload: {
            ...coords,
            label: sanitizeText(body.label ?? body.name, 'Delivery location'),
            draggable: typeof body.draggable === 'boolean' ? body.draggable : true,
          },
        },
      };
    }

    case 'UPDATE_RIDER': {
      const id = sanitizeId(body.id ?? body.riderId, '');
      if (!id) {
        return { ok: false, error: 'UPDATE_RIDER requires a non-empty id or riderId.' };
      }
      const coords = isValidLatLng(body.lat ?? body.latitude, body.lng ?? body.longitude);
      if (!coords) {
        return { ok: false, error: 'UPDATE_RIDER requires valid lat and lng coordinates.' };
      }
      const headingRaw = toFiniteNumber(body.heading);
      const heading =
        headingRaw !== null ? ((headingRaw % 360) + 360) % 360 : undefined;
      return {
        ok: true,
        command: {
          type: 'UPDATE_RIDER',
          payload: {
            id,
            ...coords,
            label: sanitizeText(body.label ?? body.name, `Rider ${id}`),
            heading,
            status: sanitizeOptionalText(body.status, 40),
          },
        },
      };
    }

    case 'REMOVE_RIDER': {
      const id = sanitizeId(body.id ?? body.riderId, '');
      if (!id) {
        return { ok: false, error: 'REMOVE_RIDER requires a non-empty id or riderId.' };
      }
      return { ok: true, command: { type: 'REMOVE_RIDER', payload: { id } } };
    }

    case 'DRAW_ROUTE': {
      const rawPath = body.path ?? body.coordinates;
      if (!Array.isArray(rawPath) || rawPath.length < 2) {
        return {
          ok: false,
          isRouteError: true,
          error: 'DRAW_ROUTE requires a path/coordinates array with at least 2 points.',
        };
      }
      if (rawPath.length > MAX_ROUTE_POINTS) {
        return {
          ok: false,
          isRouteError: true,
          error: `DRAW_ROUTE path exceeds maximum of ${MAX_ROUTE_POINTS} points.`,
        };
      }
      const path: Coordinates[] = [];
      for (const item of rawPath) {
        const pt = parseCoordinateItem(item);
        if (!pt) {
          return {
            ok: false,
            isRouteError: true,
            error: 'DRAW_ROUTE contains invalid coordinate entries.',
          };
        }
        path.push(pt);
      }
      const weightRaw = toFiniteNumber(body.strokeWeight ?? body.weight);
      const opacityRaw = toFiniteNumber(body.strokeOpacity ?? body.opacity);
      return {
        ok: true,
        command: {
          type: 'DRAW_ROUTE',
          payload: {
            id: sanitizeId(body.id ?? body.routeId, 'default') ?? 'default',
            path,
            color: sanitizeColor(body.color ?? body.strokeColor, '#0F5C4D'),
            strokeWeight: weightRaw !== null ? Math.min(12, Math.max(1, weightRaw)) : 5,
            strokeOpacity: opacityRaw !== null ? Math.min(1, Math.max(0.1, opacityRaw)) : 0.95,
            fitBounds: typeof body.fitBounds === 'boolean' ? body.fitBounds : true,
          },
        },
      };
    }

    case 'CLEAR_ROUTE': {
      const id = sanitizeId(body.id ?? body.routeId, '');
      return {
        ok: true,
        command: {
          type: 'CLEAR_ROUTE',
          payload: { id: id ?? undefined },
        },
      };
    }

    case 'SET_RADIUS': {
      const radiusRaw = toFiniteNumber(body.radius ?? body.radiusMeters);
      if (radiusRaw === null || radiusRaw < 0 || radiusRaw > MAX_RADIUS_METERS) {
        return {
          ok: false,
          error: `SET_RADIUS requires radius (meters) between 0 and ${MAX_RADIUS_METERS}.`,
        };
      }
      let center: Coordinates | undefined;
      if (isRecord(body.center)) {
        const parsedCenter = isValidLatLng(body.center.lat, body.center.lng);
        if (!parsedCenter) {
          return { ok: false, error: 'SET_RADIUS center contains invalid coordinates.' };
        }
        center = parsedCenter;
      } else if (body.lat !== undefined || body.lng !== undefined) {
        const parsedCenter = isValidLatLng(body.lat, body.lng);
        if (!parsedCenter) {
          return { ok: false, error: 'SET_RADIUS lat/lng are invalid.' };
        }
        center = parsedCenter;
      }
      const opacityRaw = toFiniteNumber(body.fillOpacity);
      const weightRaw = toFiniteNumber(body.strokeWeight);
      return {
        ok: true,
        command: {
          type: 'SET_RADIUS',
          payload: {
            center,
            radiusMeters: radiusRaw,
            color: sanitizeColor(body.color ?? body.strokeColor, '#0F5C4D'),
            fillOpacity: opacityRaw !== null ? Math.min(0.6, Math.max(0, opacityRaw)) : 0.12,
            strokeWeight: weightRaw !== null ? Math.min(8, Math.max(0, weightRaw)) : 2,
          },
        },
      };
    }

    case 'SET_ZOOM': {
      const zoomRaw = toFiniteNumber(body.zoom);
      if (zoomRaw === null || zoomRaw < 1 || zoomRaw > 21) {
        return { ok: false, error: 'SET_ZOOM requires a numeric zoom between 1 and 21.' };
      }
      return { ok: true, command: { type: 'SET_ZOOM', payload: { zoom: Math.round(zoomRaw) } } };
    }

    case 'FIT_BOUNDS': {
      const paddingRaw = toFiniteNumber(body.padding);
      const padding =
        paddingRaw !== null ? Math.min(200, Math.max(0, Math.round(paddingRaw))) : 48;

      if (body.bounds !== undefined) {
        const bounds = parseBounds(body.bounds);
        if (!bounds) {
          return {
            ok: false,
            error: 'FIT_BOUNDS bounds requires valid north, south, east, and west numbers.',
          };
        }
        return { ok: true, command: { type: 'FIT_BOUNDS', payload: { bounds, padding } } };
      }

      if (body.north !== undefined && body.south !== undefined) {
        const bounds = parseBounds(body);
        if (!bounds) {
          return { ok: false, error: 'FIT_BOUNDS bounds values are invalid.' };
        }
        return { ok: true, command: { type: 'FIT_BOUNDS', payload: { bounds, padding } } };
      }

      if (Array.isArray(body.points)) {
        if (body.points.length > MAX_FIT_POINTS) {
          return {
            ok: false,
            error: `FIT_BOUNDS points exceeds maximum of ${MAX_FIT_POINTS} entries.`,
          };
        }
        const points: Coordinates[] = [];
        for (const item of body.points) {
          const pt = parseCoordinateItem(item);
          if (!pt) {
            return { ok: false, error: 'FIT_BOUNDS points contains invalid coordinates.' };
          }
          points.push(pt);
        }
        return { ok: true, command: { type: 'FIT_BOUNDS', payload: { points, padding } } };
      }

      return { ok: true, command: { type: 'FIT_BOUNDS', payload: { padding } } };
    }

    case 'ENABLE_LOCATION_PICKER': {
      return {
        ok: true,
        command: {
          type: 'ENABLE_LOCATION_PICKER',
          payload: {
            enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
            draggable: typeof body.draggable === 'boolean' ? body.draggable : true,
            emitOnTap: typeof body.emitOnTap === 'boolean' ? body.emitOnTap : true,
          },
        },
      };
    }

    default:
      return { ok: false, error: `Unsupported command type: ${type}` };
  }
}

export function postEmbedEvent<T extends Record<string, unknown>>(
  type: EmbedEventType,
  payload: T,
  targetOrigin: string
): void {
  if (typeof window === 'undefined') return;
  const message: EmbedEventEnvelope<T> = {
    source: EMBED_MESSAGE_SOURCE,
    type,
    payload: {
      ...payload,
      timestamp: Date.now(),
    },
  };

  if (window.parent && window.parent !== window) {
    try {
      window.parent.postMessage(message, targetOrigin);
    } catch {
      // Prevent cross-origin exception from breaking the embedded map.
    }
  }
}
