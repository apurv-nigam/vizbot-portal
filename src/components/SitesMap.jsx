import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const COLORS = { indoor: "#7C3AED", outdoor: "#2563EB", other: "#64748B" };
const kind = (site) => (/indoor/i.test(site.site_type || "") ? "indoor" : /outdoor/i.test(site.site_type || "") ? "outdoor" : "other");
const hasCoords = (s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude) && !(s.latitude === 0 && s.longitude === 0);

const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * The given sites as dots on a map. The map moves to fit them whenever the list changes,
 * so picking a circle or typing in the search shows just those sites.
 */
export default function SitesMap({ sites, onOpenSite }) {
  const el = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const open = useRef(onOpenSite);
  useEffect(() => { open.current = onOpenSite; });

  useEffect(() => {
    map.current = L.map(el.current, { scrollWheelZoom: false, zoomSnap: 0.25 }).setView([22.5, 79], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    // Scrolling the page should not zoom the map by accident; a click inside turns wheel zoom on.
    map.current.on("click", () => map.current.scrollWheelZoom.enable());
    map.current.on("mouseout", () => map.current.scrollWheelZoom.disable());
    return () => { map.current.remove(); map.current = null; };
  }, []);

  const located = sites.filter(hasCoords);
  const key = located.map((s) => `${s.id}:${s.latitude}:${s.longitude}:${s.site_type}:${s.name}`).join("|");

  useEffect(() => {
    if (!map.current) return;
    layer.current.clearLayers();
    for (const s of located) {
      const marker = L.circleMarker([s.latitude, s.longitude], {
        radius: 7, weight: 2, color: "#fff", fillColor: COLORS[kind(s)], fillOpacity: 1,
      });
      marker.bindTooltip(`${esc(s.name)}${s.code ? ` (${esc(s.code)})` : ""}`, { direction: "top", offset: [0, -6] });
      marker.bindPopup(
        `<div style="min-width:170px">
           <p style="margin:0;font-weight:600;font-size:14px">${esc(s.name)}</p>
           <p style="margin:2px 0 0;font-size:12.5px;color:#64748B">${[s.code, s.site_type].filter(Boolean).map(esc).join(" · ")}</p>
           <p style="margin:2px 0 0;font-size:12.5px;color:#64748B">${[s.district, s.state].filter(Boolean).map(esc).join(", ")}</p>
           <button type="button" data-site="${esc(s.id)}" style="margin-top:8px;padding:0;border:0;background:none;color:#3B6FC0;font-weight:600;font-size:13px;cursor:pointer">Open site</button>
         </div>`,
        { closeButton: false },
      );
      marker.addTo(layer.current);
    }
    if (located.length === 1) map.current.setView([located[0].latitude, located[0].longitude], 11);
    else if (located.length > 1) map.current.fitBounds(L.latLngBounds(located.map((s) => [s.latitude, s.longitude])), { padding: [30, 30], maxZoom: 12 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // "Open site" buttons live inside Leaflet popups, outside React.
  useEffect(() => {
    const node = el.current;
    const onClick = (e) => { const id = e.target.closest?.("[data-site]")?.dataset.site; if (id) open.current?.(id); };
    node.addEventListener("click", onClick);
    return () => node.removeEventListener("click", onClick);
  }, []);

  const missing = sites.length - located.length;
  const counts = located.reduce((c, s) => ({ ...c, [kind(s)]: (c[kind(s)] || 0) + 1 }), {});
  const legend = [["outdoor", "Outdoor"], ["indoor", "Indoor"], ["other", "Other"]].filter(([k]) => counts[k]);

  return (
    <section aria-label="Sites map" className="mb-4 bg-white border border-border rounded-[14px] overflow-hidden">
      <div ref={el} className="h-[300px] sm:h-[420px] z-0" />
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
