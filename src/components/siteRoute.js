// Helpers for the route between two sites on the sites map.

const point = (s) => `${s.latitude},${s.longitude}`;

/** Google Maps driving directions. Without `from`, Google starts from the person's own location. */
export function directionsUrl(to, from) {
  const q = new URLSearchParams({ api: "1", destination: point(to), travelmode: "driving" });
  if (from) q.set("origin", point(from));
  return `https://www.google.com/maps/dir/?${q}`;
}

/** Straight-line distance in km (haversine); only used when the road route cannot be fetched. */
export function straightKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const formatKm = (km) => (km >= 100 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`);
export function formatTime(minutes) {
  const m = Math.max(1, Math.round(minutes));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

const norm = (text) => String(text ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Sites matching what was typed, best first. Matches the name or the code, ignoring case, spaces
 * and dashes ("t203" finds T-203), and forgives a small typo in the name ("chotupal" finds Chautuppal).
 */
export function searchSites(sites, text, limit = 6) {
  const q = norm(text);
  if (!q) return [];
  const allowed = q.length >= 7 ? 3 : q.length >= 5 ? 2 : q.length >= 3 ? 1 : 0;
  const scored = [];
  for (const s of sites) {
    const name = norm(s.name), code = norm(s.code);
    let score = null;
    if (name.startsWith(q) || code === q) score = 0;
    else if (code.startsWith(q) || (code && code.endsWith(q))) score = 1;
    else if (name.includes(q) || code.includes(q)) score = 2;
    else if (allowed) {
      // Compare with the start of the name, allowing it to be a little longer or shorter than what was typed.
      const d = Math.min(...[-1, 0, 1, 2].map((extra) => editDistance(q, name.slice(0, Math.max(1, q.length + extra)))));
      if (d <= allowed) score = 2 + d;
    }
    if (score != null) scored.push([score, s]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).slice(0, limit).map(([, s]) => s);
}
