import { useEffect, useRef, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { directionsUrl, searchSites } from "@/components/siteRoute";

const COLORS = { indoor: "#7C3AED", outdoor: "#2563EB", other: "#64748B" };
const ROUTE_COLOR = "#EA580C";
// Extra room at the top so the route panel does not cover either site.
const ROUTE_FIT = { paddingTopLeft: [45, 135], paddingBottomRight: [45, 40], maxZoom: 13 };
const kind = (site) => (/indoor/i.test(site.site_type || "") ? "indoor" : /outdoor/i.test(site.site_type || "") ? "outdoor" : "other");
const hasCoords = (s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude) && !(s.latitude === 0 && s.longitude === 0);

const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const LINK = "display:block;margin-top:7px;padding:0;border:0;background:none;color:#3B6FC0;font-weight:600;font-size:13px;cursor:pointer;text-align:left;text-decoration:none";

// `from` is the starting site while the person is choosing where to route to.
function popupHtml(s, from) {
  const pickable = from && from.id !== s.id;
  return `<div style="min-width:190px">
     <p style="margin:0;font-weight:600;font-size:14px">${esc(s.name)}</p>
     <p style="margin:2px 0 0;font-size:12.5px;color:#64748B">${[s.code, s.site_type].filter(Boolean).map(esc).join(" · ")}</p>
     <p style="margin:2px 0 4px;font-size:12.5px;color:#64748B">${[s.district, s.state].filter(Boolean).map(esc).join(", ")}</p>
     ${pickable
       ? `<a href="${esc(directionsUrl(s, from))}" target="_blank" rel="noopener noreferrer" data-to="${esc(s.id)}" style="${LINK}">Show route from ${esc(from.name)} in Google Maps</a>`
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
 * The given sites as dots on a map. The map moves to fit them whenever the list changes,
 * so picking a circle or typing in the search shows just those sites.
 *
 * A dot's card can start a route: choose "Route to another site", then type the other site's
 * name or code (searched in `routeSites`, default: the sites shown) or click its dot. The route
 * opens in Google Maps in a new tab; the map here only marks the two sites.
 */
export default function SitesMap({ sites, routeSites, onOpenSite }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const routeLayer = useRef(null);
  const markers = useRef(new Map());
  const open = useRef(onOpenSite);
  const [fromId, setFromId] = useState(null);
  const [toId, setToId] = useState(null);
  const fromRef = useRef(null);
  const zoomedOnRoute = useRef(false);
  useEffect(() => { open.current = onOpenSite; });

  useEffect(() => {
    map.current = L.map(el.current, { scrollWheelZoom: false, zoomSnap: 0.25 }).setView([22.5, 79], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    routeLayer.current = L.layerGroup().addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    // Scrolling the page should not zoom the map by accident; a click inside turns wheel zoom on.
    map.current.on("click", () => map.current.scrollWheelZoom.enable());
    map.current.on("mouseout", () => map.current.scrollWheelZoom.disable());
    return () => { map.current.remove(); map.current = null; };
  }, []);

  const located = sites.filter(hasCoords);
  const key = located.map((s) => `${s.id}:${s.latitude}:${s.longitude}:${s.site_type}:${s.name}`).join("|");
  const searchable = (routeSites || sites).filter(hasCoords);

  // The start must be on the map; the destination may be any site that can be searched.
  const from = located.find((s) => s.id === fromId) || null;
  const to = (from && searchable.find((s) => s.id === toId && s.id !== from.id)) || null;

  // Move the map so every listed site is in view.
  const fitAll = () => {
    if (!map.current) return;
    if (located.length === 1) map.current.setView([located[0].latitude, located[0].longitude], 11);
    else if (located.length > 1) map.current.fitBounds(L.latLngBounds(located.map((s) => [s.latitude, s.longitude])), { padding: [30, 30], maxZoom: 12 });
  };

  useEffect(() => {
    if (!map.current) return;
    layer.current.clearLayers();
    markers.current.clear();
    for (const s of located) {
      const marker = L.circleMarker([s.latitude, s.longitude], {
        radius: 7, weight: 2, color: "#fff", fillColor: COLORS[kind(s)], fillOpacity: 1,
      });
      marker.bindTooltip(`${esc(s.name)}${s.code ? ` (${esc(s.code)})` : ""}`, { direction: "top", offset: [0, -6] });
      // Built when the card opens, so it reflects whether a starting site is being routed from.
      marker.bindPopup(() => popupHtml(s, fromRef.current), { closeButton: false });
      markers.current.set(s.id, marker);
      marker.addTo(layer.current);
    }
    fitAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Ring the two ends of the route so they stand out from the other dots.
  useEffect(() => {
    fromRef.current = to ? null : from;
    for (const [id, marker] of markers.current) {
      const on = id === from?.id || id === to?.id;
      marker.setStyle({ radius: on ? 10 : 7, weight: on ? 4 : 2, color: on ? ROUTE_COLOR : "#fff" });
      if (on) marker.bringToFront();
    }
  }, [from, to, key]);

  // Mark the two chosen sites: join them with a dashed line and bring both into view.
  useEffect(() => {
    routeLayer.current?.clearLayers();
    if (!from || !to) {
      if (zoomedOnRoute.current) {
        zoomedOnRoute.current = false;
        // A zoom that is still animating would win over this one, so wait for it to finish first.
        if (map.current._animatingZoom) map.current.once("zoomend", () => fitAll());
        else fitAll();
      }
      return;
    }
    zoomedOnRoute.current = true;
    const ends = [[from.latitude, from.longitude], [to.latitude, to.longitude]];
    // A destination outside the current list has no dot yet, so give it one.
    if (!markers.current.has(to.id)) {
      L.circleMarker(ends[1], { radius: 10, weight: 4, color: ROUTE_COLOR, fillColor: COLORS[kind(to)], fillOpacity: 1 })
        .bindTooltip(`${esc(to.name)}${to.code ? ` (${esc(to.code)})` : ""}`, { direction: "top", offset: [0, -8] })
        .addTo(routeLayer.current);
    }
    L.polyline(ends, { color: ROUTE_COLOR, weight: 3, dashArray: "6 8", interactive: false, className: "site-route-link" }).addTo(routeLayer.current);
    map.current.closePopup();
    map.current.fitBounds(L.latLngBounds(ends), ROUTE_FIT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from?.id, to?.id, from?.latitude, from?.longitude, to?.latitude, to?.longitude]);

  // The buttons live inside Leaflet popups, outside React.
  useEffect(() => {
    const node = el.current;
    const onClick = (e) => {
      const pick = (attr) => e.target.closest?.(`[data-${attr}]`)?.dataset[attr];
      if (pick("from")) { setFromId(pick("from")); setToId(null); map.current.closePopup(); }
      else if (pick("to")) setToId(pick("to"));
      else if (pick("site")) open.current?.(pick("site"));
    };
    node.addEventListener("click", onClick);
    return () => node.removeEventListener("click", onClick);
  }, []);

  const stop = () => { setFromId(null); setToId(null); map.current?.closePopup(); };
  // Picking from the search opens the route straight away (allowed by browsers because it follows a click or Enter).
  const pickFromSearch = (site) => {
    setToId(site.id);
    window.open(directionsUrl(site, from), "_blank", "noopener,noreferrer");
  };

  const missing = sites.length - located.length;
  const counts = located.reduce((c, s) => ({ ...c, [kind(s)]: (c[kind(s)] || 0) + 1 }), {});
  const legend = [["outdoor", "Outdoor"], ["indoor", "Indoor"], ["other", "Other"]].filter(([k]) => counts[k]);

  return (
    <section aria-label="Sites map" className="mb-4 bg-white border border-border rounded-[14px] overflow-hidden">
      <div className="relative">
        <div ref={el} className="h-[340px] sm:h-[420px] z-0" />
        {from && (
          <div role="group" aria-label="Route" className="absolute z-10 top-2.5 left-[54px] right-2.5 sm:right-auto sm:w-[340px] px-3 py-2.5 rounded-[12px] bg-white border border-border shadow-[0_6px_20px_rgba(0,0,0,0.14)]">
            <div className="flex items-start gap-2">
              <p className="flex-1 min-w-0 text-[14px] leading-snug text-text-primary break-words">
                {to ? <><b className="font-semibold">{from.name}</b> to <b className="font-semibold">{to.name}</b></> : <>Route from <b className="font-semibold">{from.name}</b> to…</>}
              </p>
              <button type="button" aria-label="Close route" title="Close" onClick={stop} className="w-6 h-6 -mr-1 shrink-0 flex items-center justify-center rounded-full text-text-muted hover:text-text-primary hover:bg-canvas cursor-pointer"><X size={14} /></button>
            </div>
            {!to && (
              <>
                <SitePicker sites={searchable.filter((s) => s.id !== from.id)} onPick={pickFromSearch} />
                <p className="mt-1.5 text-[12.5px] text-text-muted">Or click the other site on the map.</p>
              </>
            )}
            {to && (
              <>
                <p className="mt-1 text-[13px] text-text-secondary">The route, distance and driving time open in Google Maps in a new tab.</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-semibold">
                  <a href={directionsUrl(to, from)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#3B6FC0] hover:underline">Show route in Google Maps <ExternalLink size={12} /></a>
                  <button type="button" onClick={() => setToId(null)} className="text-[#3B6FC0] hover:underline cursor-pointer">Change site</button>
                </div>
              </>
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
