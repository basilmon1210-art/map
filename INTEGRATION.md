# Kerala Atlas — Al Arabia Mandhi Integration Guide

Kerala Atlas supports two modes from the same build:

- **Standalone mode** (`/`): Full interactive Kerala district explorer, route planner, live GPS, and custom marker workspace.
- **Embedded mode** (`/?embed=true`): Minimal, full-viewport (`100vw × 100vh`) responsive map with sidebar, headers, and extra controls hidden. Controlled securely via `window.postMessage`.

---

## 1. Environment Variables

Configure these variables in Cloudflare Pages (or your local `.env`):

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_GOOGLE_MAPS_API_KEY` | Yes | Browser key restricted to HTTP referrers and only **Maps JavaScript API** (plus **Routes API** if using standalone directions). |
| `VITE_ALLOWED_PARENT_ORIGINS` | No | Optional comma-separated extra origins allowed to send/receive `postMessage` events (for staging or local testing). `https://al-arabia-store.pages.dev` is always trusted by default. |

In development (`vite dev`), `window.location.origin` is also allowed so `/integration-test.html` works locally without extra configuration.

> **Do not commit real API keys.** Restrict your key in Google Cloud Console under **Credentials → API key restrictions** to your deployed domains and required APIs.

---

## 2. Cloudflare Pages Deployment

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Headers file:** `public/_headers` is copied automatically to `dist/_headers` and allows framing from `https://al-arabia-store.pages.dev`:

```
Content-Security-Policy: frame-ancestors 'self' https://al-arabia-store.pages.dev;
Permissions-Policy: geolocation=(self "https://al-arabia-store.pages.dev")
```

Verify your Google Maps API key HTTP referrer list includes:
- `https://<your-map-deployment>.pages.dev/*`
- `https://al-arabia-store.pages.dev/*`

---

## 3. Minimal API Usage Design

Embedded mode is engineered to stay within free usage caps wherever possible:

- Initializes Google Maps **once** per mounted iframe (`<APIProvider>` wraps the map once; `libraries={['marker']}` only — no Places or Routes library loaded in embed mode).
- Enables `reuseMaps` on `<GoogleMap>` in both standalone and embedded modes.
- Updates restaurant, customer, and rider markers in place — the map instance is never recreated when coordinates change.
- Updates route polylines (`google.maps.Polyline`) and delivery radius circles (`google.maps.Circle`) imperatively via `useRef`.
- **Never** automatically calculates routes on startup.
- **Never** automatically reverse geocodes coordinates.
- **Never** initializes Places Autocomplete unless requested.
- **Never** polls any Google API.
- Displays externally supplied route coordinates (`DRAW_ROUTE`) with zero Routes API billing.
- Uses browser Geolocation (`navigator.geolocation.watchPosition`) only when the user taps the GPS button.
- Does not download or permanently cache Google map tiles.

---

## 4. `window.postMessage` Protocol

### Security Rules

- Incoming messages are checked against both `event.source === window.parent` and the trusted origin allowlist (`https://al-arabia-store.pages.dev` plus any origins in `VITE_ALLOWED_PARENT_ORIGINS`).
- Outgoing events are sent exclusively to the verified parent origin (never `'*'`).
- All coordinates, zoom levels, radii, colors, string lengths, and route arrays are strictly validated before updating the map.

### Envelope Format

Commands sent **to** the iframe accept either wrapped or flat payloads:

```json
{ "type": "SET_RESTAURANT", "payload": { "lat": 9.9816, "lng": 76.2999, "label": "Al Arabia Mandhi" } }
```

Events sent **from** the iframe always use:

```json
{
  "source": "kerala-atlas-map",
  "type": "LOCATION_SELECTED",
  "payload": {
    "lat": 9.9675,
    "lng": 76.3185,
    "source": "drag",
    "timestamp": 1766836200000
  }
}
```

---

### Incoming Commands (Parent → Map)

| Command | Payload Fields | Description |
| --- | --- | --- |
| `SET_CENTER` | `{ lat, lng, zoom? }` | Smoothly pans the map to the coordinate and optionally sets zoom (`1`–`21`). |
| `SET_RESTAURANT` | `{ lat, lng, label?, address? }` | Sets or moves the restaurant pin. Also updates the center of an active delivery radius circle. |
| `SET_CUSTOMER` | `{ lat, lng, label?, draggable? }` | Sets or moves the customer delivery pin (`draggable` defaults to `true`). |
| `UPDATE_RIDER` | `{ id, lat, lng, label?, heading?, status? }` | Creates or updates a delivery rider pin. Supports multiple simultaneous riders keyed by `id` (or `riderId`). |
| `REMOVE_RIDER` | `{ id }` | Removes a specific rider pin by `id` (or `riderId`). |
| `DRAW_ROUTE` | `{ id?, path, color?, strokeWeight?, strokeOpacity?, fitBounds? }` | Renders an externally supplied polyline (`path` or `coordinates` as `[{lat, lng}]` or `[[lat, lng]]`, 2–5000 points). Zero Google Routes API calls. |
| `CLEAR_ROUTE` | `{ id? }` | Removes a specific route polyline by `id`, or clears all routes if omitted. |
| `SET_RADIUS` | `{ center?, lat?, lng?, radiusMeters, color?, fillOpacity?, strokeWeight? }` | Draws/updates a delivery radius circle (in meters, max `500000`). Defaults center to the restaurant marker if omitted. Pass `0` to clear. |
| `SET_ZOOM` | `{ zoom }` | Sets zoom level (`1`–`21`). |
| `FIT_BOUNDS` | `{ bounds?, points?, padding? }` | Fits the camera to explicit `{ north, south, east, west }`, an array of `points`, or all visible markers/routes if omitted. |
| `ENABLE_LOCATION_PICKER` | `{ enabled?, draggable?, emitOnTap? }` | Enables/disables tap-to-select and draggable customer pin delivery selection. |

---

### Outgoing Events (Map → Parent)

| Event | Payload Fields | Description |
| --- | --- | --- |
| `MAP_READY` | `{ provider: "google", version, timestamp }` | Fired once after the Google Maps instance initializes. |
| `LOCATION_SELECTED` | `{ lat, lng, source: "click" \| "drag" \| "gps", timestamp }` | Fired when a customer selects a location via tap, dragging the pin, or live GPS while picker mode is enabled. |
| `MAP_ERROR` | `{ code, message, recoverable, recommendedFallback: "openstreetmap", timestamp }` | Fired on map load errors, invalid command payloads, or GPS errors. |
| `AUTH_ERROR` | `{ code: "AUTH_FAILURE" \| "QUOTA_EXCEEDED" \| "MISSING_API_KEY", message, recommendedFallback: "openstreetmap", timestamp }` | Fired once on API key auth failure, missing key, or quota exhaustion. No automatic retry loops occur. |
| `ROUTE_ERROR` | `{ code, message, timestamp }` | Fired when a `DRAW_ROUTE` payload is invalid. |

---

## 5. Vanilla JavaScript Integration Example

```html
<div id="map-container" style="width: 100%; height: 420px;">
  <iframe
    id="delivery-map"
    src="https://your-kerala-atlas.pages.dev/?embed=true"
    style="width: 100%; height: 100%; border: 0;"
    allow="geolocation"
    loading="lazy"
    title="Al Arabia Mandhi Delivery Map"
  ></iframe>
</div>

<script>
  const MAP_ORIGIN = 'https://your-kerala-atlas.pages.dev';
  const iframe = document.getElementById('delivery-map');

  function sendMapCommand(type, payload = {}) {
    iframe.contentWindow.postMessage({ type, payload }, MAP_ORIGIN);
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== MAP_ORIGIN) return;
    if (!event.data || event.data.source !== 'kerala-atlas-map') return;

    const { type, payload } = event.data;

    switch (type) {
      case 'MAP_READY':
        sendMapCommand('SET_RESTAURANT', {
          lat: 9.9816,
          lng: 76.2999,
          label: 'Al Arabia Mandhi',
        });
        sendMapCommand('SET_RADIUS', { radiusMeters: 5000 });
        sendMapCommand('ENABLE_LOCATION_PICKER', { enabled: true, draggable: true });
        sendMapCommand('SET_CENTER', { lat: 9.9816, lng: 76.2999, zoom: 13 });
        break;

      case 'LOCATION_SELECTED':
        console.log('Selected delivery coords:', payload.lat, payload.lng, payload.source);
        // Save payload.lat & payload.lng into your checkout form here.
        break;

      case 'AUTH_ERROR':
      case 'MAP_ERROR':
        if (payload.recommendedFallback === 'openstreetmap') {
          // Switch your storefront container to your OpenStreetMap/Leaflet component here.
          console.warn('Switching to OpenStreetMap fallback:', payload.message);
        }
        break;

      case 'ROUTE_ERROR':
        console.error('Invalid route data:', payload.message);
        break;
    }
  });
</script>
```

---

## 6. OpenStreetMap Fallback Pattern

When `AUTH_ERROR` or an unrecoverable `MAP_ERROR` fires (including `QUOTA_EXCEEDED` or `MISSING_API_KEY`), the embedded map stops retrying and sends `recommendedFallback: "openstreetmap"`. Your parent website (`al-arabia-store.pages.dev`) can hide the Google Maps `<iframe>` and immediately render a standalone OpenStreetMap view (e.g., Leaflet + OSM tiles) without mixing Google Maps content with third-party map tiles.

---

## 7. Android WebView & Mobile Browser Notes

- Touch gestures use `gestureHandling="greedy"` for single-finger panning and smooth marker dragging on mobile screens.
- To support live GPS inside Android WebView, enable geolocation on the WebView settings and grant `onGeolocationPermissionsShowPrompt`.
- Ensure your WebView allows DOM storage (`domStorageEnabled = true`) and JavaScript (`javaScriptEnabled = true`).

---

## 8. Local Test Page

Run the app and open `/integration-test.html` to interactively test every command, inspect emitted events, simulate multiple moving riders, draw external routes, and verify error handling.

```bash
npm run dev
# Visit http://localhost:3000/integration-test.html
```

## Al Arabia management deployment

The dedicated Cloudflare Pages project is al-arabia-kerala-atlas. Build this branch using VITE_RESTAURANT_ONLY=true and serve dist. The management parent sends an origin-only referrer and embeds /?embed=true&overlay=restaurant. That mode leaves the existing Leaflet controls and interactive markers visible above the synchronized map. It acknowledges overlay support in MAP_READY. A direct visit to the dedicated deployment displays instructions without initializing Maps. Ordinary builds still support the standalone explorer.

Keep VITE_GOOGLE_MAPS_API_KEY unset until a browser key is approved for Maps JavaScript API only and the exact https://al-arabia-kerala-atlas.pages.dev/* referrer. Vite embeds the browser key in the output. Never use a server key. Rebuild and redeploy for key changes. The first staging deployment deliberately omits a key to exercise the AUTH_ERROR fallback.
