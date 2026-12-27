import type { Coordinates, KeralaDistrict, MarkerCategory } from '../types/keralaMap';

export const KERALA_CENTER: Coordinates = {
  lat: 10.5276,
  lng: 76.2144,
};

export const KERALA_DEFAULT_ZOOM = 7;

export const KERALA_BOUNDS = {
  north: 12.95,
  south: 8.05,
  west: 74.55,
  east: 77.75,
};

/**
 * Administrative headquarters reference coordinates for all 14 districts of Kerala,
 * ordered north to south. Using static district centers avoids unnecessary
 * Geocoding API calls on initial load.
 */
export const KERALA_DISTRICTS: KeralaDistrict[] = [
  {
    id: 'kasaragod',
    name: 'Kasaragod',
    headquarters: 'Kasaragod',
    region: 'North',
    center: { lat: 12.4996, lng: 74.9869 },
    zoom: 11,
  },
  {
    id: 'kannur',
    name: 'Kannur',
    headquarters: 'Kannur',
    region: 'North',
    center: { lat: 11.8745, lng: 75.3704 },
    zoom: 11,
  },
  {
    id: 'wayanad',
    name: 'Wayanad',
    headquarters: 'Kalpetta',
    region: 'North',
    center: { lat: 11.6103, lng: 76.0825 },
    zoom: 11,
  },
  {
    id: 'kozhikode',
    name: 'Kozhikode',
    headquarters: 'Kozhikode',
    region: 'North',
    center: { lat: 11.2588, lng: 75.7804 },
    zoom: 11,
  },
  {
    id: 'malappuram',
    name: 'Malappuram',
    headquarters: 'Malappuram',
    region: 'North',
    center: { lat: 11.051, lng: 76.0711 },
    zoom: 11,
  },
  {
    id: 'palakkad',
    name: 'Palakkad',
    headquarters: 'Palakkad',
    region: 'Central',
    center: { lat: 10.7867, lng: 76.6548 },
    zoom: 11,
  },
  {
    id: 'thrissur',
    name: 'Thrissur',
    headquarters: 'Thrissur',
    region: 'Central',
    center: { lat: 10.5276, lng: 76.2144 },
    zoom: 11,
  },
  {
    id: 'ernakulam',
    name: 'Ernakulam',
    headquarters: 'Kakkanad (Kochi)',
    region: 'Central',
    center: { lat: 9.9816, lng: 76.2999 },
    zoom: 11,
  },
  {
    id: 'idukki',
    name: 'Idukki',
    headquarters: 'Painavu',
    region: 'Central',
    center: { lat: 9.8494, lng: 76.9685 },
    zoom: 10,
  },
  {
    id: 'kottayam',
    name: 'Kottayam',
    headquarters: 'Kottayam',
    region: 'Central',
    center: { lat: 9.5916, lng: 76.5222 },
    zoom: 11,
  },
  {
    id: 'alappuzha',
    name: 'Alappuzha',
    headquarters: 'Alappuzha',
    region: 'South',
    center: { lat: 9.4981, lng: 76.3388 },
    zoom: 11,
  },
  {
    id: 'pathanamthitta',
    name: 'Pathanamthitta',
    headquarters: 'Pathanamthitta',
    region: 'South',
    center: { lat: 9.2648, lng: 76.787 },
    zoom: 11,
  },
  {
    id: 'kollam',
    name: 'Kollam',
    headquarters: 'Kollam',
    region: 'South',
    center: { lat: 8.8932, lng: 76.6141 },
    zoom: 11,
  },
  {
    id: 'thiruvananthapuram',
    name: 'Thiruvananthapuram',
    headquarters: 'Thiruvananthapuram',
    region: 'South',
    center: { lat: 8.5241, lng: 76.9366 },
    zoom: 11,
  },
];

export const MARKER_CATEGORY_META: Record<
  MarkerCategory,
  { label: string; background: string; borderColor: string; glyphColor: string }
> = {
  landmark: {
    label: 'Landmark',
    background: '#0F5C4D',
    borderColor: '#083A30',
    glyphColor: '#FFFFFF',
  },
  stay: {
    label: 'Stay',
    background: '#4F46E5',
    borderColor: '#312E81',
    glyphColor: '#FFFFFF',
  },
  food: {
    label: 'Food',
    background: '#B45309',
    borderColor: '#78350F',
    glyphColor: '#FFFFFF',
  },
  transit: {
    label: 'Transit',
    background: '#0369A1',
    borderColor: '#0C4A6E',
    glyphColor: '#FFFFFF',
  },
  custom: {
    label: 'Custom',
    background: '#334155',
    borderColor: '#0F172A',
    glyphColor: '#FFFFFF',
  },
};

export function formatCoords(coords: Coordinates, decimals = 4): string {
  return `${coords.lat.toFixed(decimals)}, ${coords.lng.toFixed(decimals)}`;
}

export function parseCoordsInput(raw: string): Coordinates | null {
  const parts = raw
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDuration(millis: number): string {
  if (!Number.isFinite(millis) || millis <= 0) return '0 min';
  const totalMinutes = Math.round(millis / 60000);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}
