import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, X } from "lucide-react";
import { fetchGoogleRoute, loadGoogleMaps } from "@/lib/googleMaps";
import { directionsUrl, formatKm, formatTime, searchSites, straightKm } from "@/components/siteRoute";

const COLORS = { indoor: "#7C3AED", outdoor: "#2563EB", other: "#64748B" };
const ROUTE_COLOR = "#1A73E8";
const END_RING = "#EA580C";
// Extra room at the top so the route panel does not cover an end of the route.
const ROUTE_PADDING = { top: 140, left: 45, right: 45, bottom: 40 };
const kind = (site) => (/indoor/i.test(site.site_type || "") ? "indoor" : /outdoor/i.test(site.site_type || "") ? "outdoor" : "other");
const hasCoords = (s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude) && !(s.latitude === 0 && s.longitude === 0);
const position = (s) => ({ lat: s.latitude, lng: s.longitude });
const title = (s) => `${s.name}${s.code ? ` (${s.code})` : ""}`;

const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const LINK = "display:block;margin-top:7px;padding:0;border:0;background:none;color:#3B6FC0;font-weight:600;font-size:13px;font-family:inherit;cursor:pointer;text-align:left;text-decoration:none";

// `from` is the starting site while the person is choosing where to route to.
function cardHtml(s, from) {
  const pickable = from && from.id !== s.id;
  return `<div style="min-width:190px;padding:2px 4px 4px;font-family:'DM Sans',sans-serif">
     <p style="margin:0;font-weight:600;font-size:14px;color:#1A1A1A">${esc(s.name)}</p>
     <p style="margin:2px 0 0;font-size:12.5px;color:#64748B">${[s.code, s.site_type].filter(Boolean).map(esc).join(" · ")}</p>
     <p style="margin:2px 0 4px;font-size:12.5px;color:#64748B">${[s.district, s.state].filter(Boolean).map(esc).join(", ")}</p>
     ${pickable
       ? `<button type="button" data-to="${esc(s.id)}" style="${LINK}">Show route from ${esc(from.name)}</button>`
       : `<button type="button" data-from="${esc(s.id)}" style="${LINK}">Route to another site</button>
          <a href="${esc(directionsUrl(s))}" target="_blank" rel="noopener noreferrer" style="${LINK}">Directions from my location</a>`}
     <button type="button" data-site="${esc(s.id)}" style="${LINK}">Open site</button>
   </div>`;
}

/** Type part of a site's name or code and pick it from the matches. */
function SitePicker({ sites, onPick }) {
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const matches = searchSites(sites, text);
  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, matches.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && matches[active]) { e.preventDefault(); onPick(matches[active]); }
  };
  return (
    <div className="relative mt-1.5">
      <input
        autoFocus role="combobox" aria-label="Site to route to" aria-expanded={matches.length > 0} aria-controls="route-site-matches"
        value={text} onChange={(e) => { setText(e.target.value); setActive(0); }} onKeyDown={onKeyDown}
        placeholder="Type a site name or code"
        className="w-full h-[38px] px-3 rounded-lg border-[1.5px] border-border bg-white text-[16px] lg:text-[14px] text-text-primary placeholder:text-text-disabled outline-none focus:border-accent"
      />
      {text.trim() && (
        <ul id="route-site-matches" role="listbox" aria-label="Matching sites" className="mt-1 max-h-[190px] overflow-y-auto rounded-lg border border-border bg-white">
          {matches.length === 0 && <li className="px-3 py-2 text-[13px] text-text-muted">No site with coordinates matches this.</li>}
          {matches.map((s, i) => (
            <li key={s.id} role="option" aria-selected={i === active}
              onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(s)}
              className={`px-3 py-1.5 cursor-pointer ${i === active ? "bg-accent-light" : ""}`}>
              <span className="text-[14px] font-medium text-text-primary">{s.name}</span>
              {s.code && <span className="ml-2 text-[12.5px] font-mono text-text-muted">{s.code}</span>}
              <span className="block text-[12.5px] text-text-muted">{[s.district, s.state].filter(Boolean).join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The given sites as dots on a Google map. The map moves to fit them whenever the list changes,
 * so picking a circle or typing in the search shows just those sites.
 *
 * A dot's card can start a route: choose "Route to another site", then type the other site's
 * name or code (searched in `routeSites`, default: the sites shown) or click its dot. Google's
 * driving route is drawn on the map with its distance and driving time.
 */
export default function SitesMap({ sites, routeSites, onOpenSite }) {
  const el = useRef(null);
  const g = useRef(null); // { maps, map, card } once Google Maps has loaded
  const markers = useRef(new Map());
  const routeShapes = useRef([]);
  const open = useRef(onOpenSite);
  const fromRef = useRef(null);
  const zoomedOnRoute = useRef(false);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "failed"
  const [fromId, setFromId] = useState(null);
  const [toId, setToId] = useState(null);
  // { status: "loading" | "ok" | "failed", km, minutes } for the route between the two chosen sites.
  const [route, setRoute] = useState(null);
  useEffect(() => { open.current = onOpenSite; });

  useEffect(() => {
    let gone = false;
    // Google calls this when it refuses the key (wrong website, billing off, API not enabled).
    window.gm_authFailure = () => { if (!gone) setStatus("failed"); };
    loadGoogleMaps().then((maps) => {
      if (gone) return;
      const map = new maps.Map(el.current, {
        center: { lat: 22.5, lng: 79 }, zoom: 5,
        // Scrolling the page must not zoom the map by accident: Ctrl + scroll, or two fingers on a phone.
        gestureHandling: "cooperative",
        clickableIcons: false, streetViewControl: false, fullscreenControl: false,
        mapTypeControlOptions: { position: maps.ControlPosition.TOP_RIGHT },
      });
      g.current = { maps, map, card: new maps.InfoWindow({ headerDisabled: true }) };
      setStatus("ready");
    }).catch(() => { if (!gone) setStatus("failed"); });
    return () => { gone = true; g.current = null; };
  }, []);

  const located = sites.filter(hasCoords);
  const key = located.map((s) => `${s.id}:${s.latitude}:${s.longitude}:${s.site_type}:${s.name}:${s.code}`).join("|");
  const searchable = (routeSites || sites).filter(hasCoords);

  // The start must be on the map; the destination may be any site that can be searched.
  const from = located.find((s) => s.id === fromId) || null;
  const to = (from && searchable.find((s) => s.id === toId && s.id !== from.id)) || null;

  const dot = (s, highlighted) => ({
    path: g.current.maps.SymbolPath.CIRCLE,
    scale: highlighted ? 10 : 7.5,
    fillColor: COLORS[kind(s)], fillOpacity: 1,
    strokeColor: highlighted ? END_RING : "#fff", strokeWeight: highlighted ? 4 : 2,
  });

  // Move the map so every listed site is in view, without zooming in too far on one or two sites.
  const fitAll = () => {
    if (!g.current || located.length === 0) return;
    const { maps, map } = g.current;
    if (located.length === 1) { map.setCenter(position(located[0])); map.setZoom(11); return; }
    const bounds = new maps.LatLngBounds();
    located.forEach((s) => bounds.extend(position(s)));
    maps.event.addListenerOnce(map, "idle", () => { if (map.getZoom() > 12) map.setZoom(12); });
    map.fitBounds(bounds, 40);
  };

  // One dot per site. Clicking it opens its card.
  useEffect(() => {
    if (status !== "ready") return;
    const { maps, map, card } = g.current;
    card.close();
    for (const marker of markers.current.values()) marker.setMap(null);
    markers.current.clear();
    for (const s of located) {
      // Not "optimized", so each dot is a real element that screen readers and tests can find by its title.
      const marker = new maps.Marker({ map, position: position(s), title: title(s), icon: dot(s, false), optimized: false });
      marker.addListener("click", () => {
        // Built when the card opens, so it reflects whether a starting site is being routed from.
        card.setContent(cardHtml(s, fromRef.current));
        card.open({ map, anchor: marker });
      });
      markers.current.set(s.id, marker);
    }
    fitAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, key]);

  // Ring the two ends of the route so they stand out from the other dots.
  useEffect(() => {
    fromRef.current = to ? null : from;
    if (status !== "ready") return;
    for (const s of located) {
      const on = s.id === from?.id || s.id === to?.id;
      const marker = markers.current.get(s.id);
      marker?.setIcon(dot(s, on));
      marker?.setZIndex(on ? 1000 : null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, from, to, key]);

  // Fetch and draw the route whenever both ends are chosen.
  useEffect(() => {
    if (status !== "ready") return;
    const { maps, map, card } = g.current;
    routeShapes.current.forEach((shape) => shape.setMap(null));
    routeShapes.current = [];
    const keep = (shape) => { routeShapes.current.push(shape); return shape; };
    if (!from || !to) {
      // Leaving a route: go back to showing all the sites.
      if (zoomedOnRoute.current) { zoomedOnRoute.current = false; fitAll(); }
      setRoute(null);
      return;
    }
    zoomedOnRoute.current = true;
    card.close();
    // A destination outside the current list has no dot yet, so give it one.
    if (!markers.current.has(to.id)) {
      keep(new maps.Marker({ map, position: position(to), title: title(to), icon: dot(to, true), zIndex: 1000, optimized: false }));
    }
    const fit = (points) => {
      const bounds = new maps.LatLngBounds();
      points.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, ROUTE_PADDING);
    };
    const ends = [position(from), position(to)];
    fit(ends);
    setRoute({ status: "loading" });
    const abort = new AbortController();
    fetchGoogleRoute(from, to, abort.signal).then((r) => {
      if (abort.signal.aborted) return;
      keep(new maps.Polyline({ map, path: r.line, strokeColor: "#fff", strokeWeight: 9, strokeOpacity: 0.9, clickable: false, zIndex: 1 }));
      keep(new maps.Polyline({ map, path: r.line, strokeColor: ROUTE_COLOR, strokeWeight: 5, strokeOpacity: 1, clickable: false, zIndex: 2 }));
      fit(r.line);
      setRoute({ status: "ok", km: r.km, minutes: r.minutes });
    }).catch((err) => {
      if (err.name === "AbortError" || abort.signal.aborted) return;
      // No road route: join the two sites with a dashed straight line instead.
      keep(new maps.Polyline({
        map, path: ends, strokeOpacity: 0, clickable: false,
        icons: [{ icon: { path: "M 0,-1 0,1", strokeColor: END_RING, strokeOpacity: 1, scale: 3 }, offset: "0", repeat: "14px" }],
      }));
      setRoute({ status: "failed", km: straightKm(from, to) });
    });
    return () => abort.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, from?.id, to?.id, from?.latitude, from?.longitude, to?.latitude, to?.longitude]);

  // The buttons live inside the map's site card, outside React.
  useEffect(() => {
    const node = el.current;
    const onClick = (e) => {
      const pick = (attr) => e.target.closest?.(`[data-${attr}]`)?.dataset[attr];
      if (pick("from")) { setFromId(pick("from")); setToId(null); g.current?.card.close(); }
      else if (pick("to")) setToId(pick("to"));
      else if (pick("site")) open.current?.(pick("site"));
    };
    node.addEventListener("click", onClick);
    return () => node.removeEventListener("click", onClick);
  }, []);

  const stop = () => { setFromId(null); setToId(null); g.current?.card.close(); };

  const missing = sites.length - located.length;
  const counts = located.reduce((c, s) => ({ ...c, [kind(s)]: (c[kind(s)] || 0) + 1 }), {});
  const legend = [["outdoor", "Outdoor"], ["indoor", "Indoor"], ["other", "Other"]].filter(([k]) => counts[k]);

  return (
    <section aria-label="Sites map" className="mb-4 bg-white border border-border rounded-[14px] overflow-hidden">
      <div className="relative">
        <div ref={el} className="h-[340px] sm:h-[420px] z-0 bg-canvas" />
        {status === "loading" && (
          <p className="absolute inset-0 flex items-center justify-center gap-2 text-[14px] text-text-muted pointer-events-none"><Loader2 size={15} className="animate-spin" /> Loading the map…</p>
        )}
        {status === "failed" && (
          <p role="alert" className="absolute inset-0 z-10 flex items-center justify-center px-6 text-center text-[14px] text-text-secondary bg-canvas">Could not load Google Maps. Check your connection and reload the page.</p>
        )}
        {status === "ready" && from && (
          <div role="group" aria-label="Route" className="absolute z-10 top-2.5 left-2.5 right-2.5 sm:right-auto sm:w-[340px] px-3 py-2.5 rounded-[12px] bg-white border border-border shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
            <div className="flex items-start gap-2">
              <p className="flex-1 min-w-0 text-[14px] leading-snug text-text-primary break-words">
                {to ? <><b className="font-semibold">{from.name}</b> to <b className="font-semibold">{to.name}</b></> : <>Route from <b className="font-semibold">{from.name}</b> to…</>}
              </p>
              <button type="button" aria-label="Close route" title="Close" onClick={stop} className="w-6 h-6 -mr-1 shrink-0 flex items-center justify-center rounded-full text-text-muted hover:text-text-primary hover:bg-canvas cursor-pointer"><X size={14} /></button>
            </div>
            {!to && (
              <>
                <SitePicker sites={searchable.filter((s) => s.id !== from.id)} onPick={(s) => setToId(s.id)} />
                <p className="mt-1.5 text-[12.5px] text-text-muted">Or click the other site on the map.</p>
              </>
            )}
            {to && (
              <div aria-live="polite">
                {route?.status === "loading" && <p className="mt-1 flex items-center gap-1.5 text-[13px] text-text-muted"><Loader2 size={13} className="animate-spin" /> Finding the road route…</p>}
                {route?.status === "ok" && (
                  <p className="mt-1 text-[13px] text-text-secondary">
                    <span className="text-[18px] font-bold tracking-[-0.3px] text-text-primary">{formatKm(route.km)}</span> by road, about {formatTime(route.minutes)} driving
                  </p>
                )}
                {route?.status === "failed" && (
                  <p className="mt-1 text-[13px] text-text-secondary">Could not get the road route. Straight-line distance is <b className="font-semibold text-text-primary">{formatKm(route.km)}</b>; the road will be longer.</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-semibold">
                  <a href={directionsUrl(to, from)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#3B6FC0] hover:underline">Open in Google Maps <ExternalLink size={12} /></a>
                  <button type="button" onClick={() => setToId(null)} className="text-[#3B6FC0] hover:underline cursor-pointer">Change site</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 border-t border-border text-[13px] text-text-secondary">
        <span className="font-medium text-text-primary">{located.length} site{located.length !== 1 ? "s" : ""} on the map</span>
        {legend.map(([k, label]) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[k] }} /> {label} ({counts[k]})
          </span>
        ))}
        {missing > 0 && <span className="sm:ml-auto text-text-muted">{missing} site{missing !== 1 ? "s have" : " has"} no coordinates</span>}
      </div>
    </section>
  );
}
