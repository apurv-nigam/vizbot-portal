// Loads the Google Maps JavaScript API once, on first use. The key is a browser key that
// Google only accepts from this portal's web address.
const KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY;

let loading = null;

/** Resolves with `google.maps` once the core, map and marker libraries are ready. */
export function loadGoogleMaps() {
  if (!KEY) return Promise.reject(new Error("Google Maps key is not set"));
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const fail = (message) => { loading = null; reject(new Error(message)); };
      window.__googleMapsReady = () => {
        const maps = window.google.maps;
        Promise.all(["core", "maps", "marker"].map((lib) => maps.importLibrary(lib)))
          .then(() => resolve(maps), () => fail("Could not load Google Maps"));
      };
      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&v=weekly&loading=async&callback=__googleMapsReady`;
      script.async = true;
      script.onerror = () => { script.remove(); fail("Could not load Google Maps"); };
      document.head.appendChild(script);
    });
  }
  return loading;
}

/**
 * The driving route between two sites from Google's Routes API (the same roads as Google Maps,
 * without live traffic). Returns { km, minutes, line } where line is a list of { lat, lng }.
 */
export async function fetchGoogleRoute(from, to, signal) {
  const at = (s) => ({ location: { latLng: { latitude: s.latitude, longitude: s.longitude } } });
  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": KEY,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify({ origin: at(from), destination: at(to), travelMode: "DRIVE", routingPreference: "TRAFFIC_UNAWARE" }),
  });
  if (!res.ok) throw new Error(`Routing failed (${res.status})`);
  const route = (await res.json()).routes?.[0];
  if (!route?.polyline?.encodedPolyline) throw new Error("No route found");
  return {
    km: (route.distanceMeters || 0) / 1000,
    minutes: parseFloat(route.duration) / 60, // sent as "10672s"
    line: decodePolyline(route.polyline.encodedPolyline),
  };
}

/** Google's encoded polyline format, to a list of { lat, lng }. */
export function decodePolyline(text) {
  const points = [];
  let i = 0, lat = 0, lng = 0;
  const next = () => {
    let result = 0, shift = 0, byte;
    do { byte = text.charCodeAt(i++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < text.length) {
    lat += next(); lng += next();
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}
