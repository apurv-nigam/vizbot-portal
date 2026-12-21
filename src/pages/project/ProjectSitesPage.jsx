import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Search, Loader2, MapPin, User, ChevronDown, ExternalLink, Plus, List, Map as MapIcon, Check } from "lucide-react";
import { useSites, useGroups, useGroup, useGroupsById, useTransferSite } from "@/lib/queries";
import { peopleForSites, roleLabel } from "@/components/people";
import { useAuth0 } from "@auth0/auth0-react";
import { apiRequest } from "@/lib/api";
import { useQueryClient } from "@tanstack/react-query";
import { Modal } from "@/components/ui/modal";
import { useUser } from "@/auth/UserProvider";
import { can } from "@/lib/permissions";
import { getDescendantIds } from "@/lib/constants";
import ProjectShell from "@/components/ProjectShell";

// The map library is large; load it only when this page is opened.
const SitesMap = lazy(() => import("@/components/SitesMap"));
import { Button } from "@/components/ui/button";
import SiteFormModal from "@/components/SiteFormModal";
import SiteDetail from "@/components/SiteDetail";

// ── Assign Group Modal ──
function AssignGroupModal({ open, onClose, siteIds, groups, projectId }) {
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [transferring, setTransferring] = useState(false);
  const transferSite = useTransferSite();
  const leafGroups = groups.filter((g) => {
    const children = groups.filter((c) => c.parent_id === g.id);
    return children.length === 0;
  });

  async function handleAssign() {
    if (!selectedGroupId || siteIds.length === 0) return;
    setTransferring(true);
    try {
      for (const siteId of siteIds) { await transferSite.mutateAsync({ siteId, targetGroupId: selectedGroupId }); }
      setSelectedGroupId("");
      onClose();
    } catch {}
    setTransferring(false);
  }

  return (
    <Modal open={open} onClose={onClose}>
      <div className="p-6">
        <h3 className="text-2xl font-semibold text-text-primary mb-1">Assign to Group</h3>
        <p className="text-md text-text-secondary mb-5">Move {siteIds.length} site{siteIds.length !== 1 ? "s" : ""} to a group.</p>
        <div className="mb-5">
          <div className="relative">
            <select value={selectedGroupId} onChange={(e) => setSelectedGroupId(e.target.value)} className="appearance-none w-full h-[42px] pl-3.5 pr-8 rounded-lg border-[1.5px] border-border bg-white text-md cursor-pointer outline-none focus:border-accent">
              <option value="">Select a group...</option>
              {leafGroups.map((g) => <option key={g.id} value={g.id}>{g.name}{g.category ? ` (${g.category})` : ""}</option>)}
            </select>
            <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={transferring}>Cancel</Button>
          <Button size="sm" onClick={handleAssign} disabled={transferring || !selectedGroupId}>
            {transferring ? <Loader2 size={14} className="animate-spin" /> : `Assign ${siteIds.length} Site${siteIds.length !== 1 ? "s" : ""}`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ── Technician picking ──
function useSetTechnician() {
  const { getAccessTokenSilently } = useAuth0();
  const qc = useQueryClient();
  return async (siteIds, userId) => {
    const token = await getAccessTokenSilently();
    for (const siteId of siteIds) { await apiRequest(`/api/v1/sites/${siteId}`, { token, method: "PATCH", body: { technician_id: userId } }); }
    await qc.invalidateQueries({ queryKey: ["sites"] });
  };
}

function PeopleList({ people, currentId, busyId, onPick, autoFocus, emptyText = "No one is in this site's circle yet. Add people to the circle in Project settings." }) {
  const [q, setQ] = useState("");
  if (!people) return <div className="flex items-center justify-center py-8"><Loader2 size={14} className="animate-spin text-text-muted" /></div>;
  const shown = people.filter((m) => !q || `${m.name || ""} ${m.email || ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      {people.length > 6 && (
        <div className="relative p-2 border-b border-canvas">
          <Search size={13} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-disabled" />
          <input autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter people…" className="h-[34px] w-full pl-8 pr-2 rounded-md border border-border bg-white text-md outline-none focus:border-accent" autoComplete="off" />
        </div>
      )}
      <div className="max-h-[280px] overflow-y-auto">
        {shown.length === 0 ? (
          <p className="px-4 py-6 text-center text-md text-text-muted">{people.length ? "No one matches" : emptyText}</p>
        ) : shown.map((m) => (
          <button key={m.user_id} type="button" onClick={() => onPick(m.user_id)} disabled={!!busyId} className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-surface-hover disabled:opacity-60 transition-colors cursor-pointer">
            <div className="w-7 h-7 rounded-full bg-accent-light flex items-center justify-center shrink-0">
              <span className="text-xs font-bold text-accent-text">{(m.name || m.email || "?")[0].toUpperCase()}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-md font-medium text-text-primary truncate">{m.name || m.email}</p>
              <p className="text-sm text-text-muted truncate">{roleLabel(m.role)}</p>
            </div>
            {busyId === m.user_id ? <Loader2 size={14} className="animate-spin text-text-muted" /> : currentId === m.user_id && <Check size={15} className="text-accent shrink-0" />}
          </button>
        ))}
      </div>
    </>
  );
}

function AssignTechModal({ open, onClose, siteIds, people }) {
  const setTechnician = useSetTechnician();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  async function pick(userId) {
    setBusyId(userId); setError("");
    try { await setTechnician(siteIds, userId); onClose(); } catch (e) { setError(e.message || "Could not change the technician. Try again."); }
    setBusyId(null);
  }
  return (
    <Modal open={open} onClose={onClose}>
      <div className="p-6">
        <h3 className="text-2xl font-semibold text-text-primary mb-1">Change technician</h3>
        <p className="text-md text-text-secondary mb-4">Pick who looks after {siteIds.length} selected site{siteIds.length !== 1 ? "s" : ""}.</p>
        <div className="border border-border rounded-lg overflow-hidden">
          <PeopleList people={people} busyId={busyId} onPick={pick} autoFocus emptyText="No one is in every circle of the selected sites. Pick sites from one circle, or add people to the circles in Project settings." />
        </div>
        <p className="mt-2 text-base text-text-muted">Only people in the sites' circles are listed.</p>
        {error && <p role="alert" className="mt-3 text-base text-red-600">{error}</p>}
        <div className="flex justify-end mt-4"><Button variant="secondary" size="sm" onClick={onClose} disabled={!!busyId}>Cancel</Button></div>
      </div>
    </Modal>
  );
}

/** The technician's name in a row; managers click it to change the technician. */
function TechnicianCell({ site, people, editable }) {
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [above, setAbove] = useState(false);
  const [error, setError] = useState("");
  const box = useRef(null);
  const setTechnician = useSetTechnician();

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  async function pick(userId) {
    if (userId === site.technician_id) { setOpen(false); return; }
    setBusyId(userId); setError("");
    try { await setTechnician([site.id], userId); setOpen(false); } catch (e) { setError(e.message || "Could not change the technician. Try again."); }
    setBusyId(null);
  }

  const name = site.technician_name ? (
    <span className="flex items-center gap-1.5 min-w-0">
      <span className="w-5 h-5 rounded-full bg-accent-light flex items-center justify-center shrink-0">
        <span className="text-[8px] font-bold text-accent-text">{site.technician_name[0].toUpperCase()}</span>
      </span>
      <span className="text-base text-text-primary truncate">{site.technician_name}</span>
    </span>
  ) : <span className="text-base text-text-disabled">No technician</span>;

  if (!editable) return name;
  return (
    <div ref={box} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        title="Change technician"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => { setAbove(window.innerHeight - e.currentTarget.getBoundingClientRect().bottom < 340); setOpen((o) => !o); }}
        className="group max-w-full flex items-center gap-1 -mx-1.5 px-1.5 py-1 rounded-md hover:bg-canvas cursor-pointer"
      >
        {name}
        <ChevronDown size={12} className="shrink-0 text-text-muted opacity-60 group-hover:opacity-100" />
      </button>
      {open && (
        <div className={`absolute z-30 left-0 w-[260px] bg-white border border-border rounded-[10px] shadow-[0_10px_30px_rgba(0,0,0,0.14)] overflow-hidden ${above ? "bottom-full mb-1" : "top-full mt-1"}`}>
          <p className="px-3.5 pt-2.5 pb-1 text-xs font-semibold uppercase tracking-[0.04em] text-text-muted">Technician for {site.name}</p>
          <PeopleList people={people} currentId={site.technician_id} busyId={busyId} onPick={pick} autoFocus />
          {error && <p role="alert" className="px-3.5 py-2 border-t border-canvas text-sm text-red-600">{error}</p>}
        </div>
      )}
    </div>
  );
}

// ── Site Card (row-style on desktop, stacks on mobile) ──
function SiteCard({ site, group, selected, onSelect, onClick, people, editable }) {
  return (
    <div
      onClick={onClick}
      className={`bg-white border rounded-[10px] px-4 py-2.5 cursor-pointer transition-all ${
        selected ? "border-accent bg-accent-light/30 shadow-[0_0_0_1px_var(--color-accent)]" : "border-border hover:border-accent/30 hover:shadow-[0_2px_8px_rgba(0,0,0,0.04)]"
      }`}
    >
      {/* Desktop: single row */}
      <div className="hidden lg:flex items-center gap-4">
        <div
          onClick={(e) => { e.stopPropagation(); onSelect(); }}
          className={`w-4 h-4 rounded border-[1.5px] flex items-center justify-center cursor-pointer shrink-0 ${
            selected ? "bg-accent border-accent" : "border-[#CBD5E1] bg-white"
          }`}
        >
          {selected && <span className="text-white text-2xs font-bold">✓</span>}
        </div>

        {/* Site name + code */}
        <div className="w-[200px] min-w-0 shrink-0">
          <p className="text-md font-semibold text-text-primary truncate">{site.name}</p>
          {site.code && <p className="text-xs font-mono text-text-muted">{site.code}</p>}
        </div>

        {/* Group */}
        <div className="w-[180px] min-w-0 shrink-0">
          {group ? (
            <>
              <p className="text-base font-medium text-accent truncate">{group.name}</p>
              {group.category && <p className="text-2xs font-semibold uppercase tracking-[0.03em] text-text-muted">{group.category}</p>}
            </>
          ) : (
            <span className="text-base text-text-disabled">—</span>
          )}
        </div>

        {/* Technician */}
        <div className="w-[170px] min-w-0 shrink-0">
          <TechnicianCell site={site} people={people} editable={editable} />
        </div>

        {/* District + Map */}
        <div className="flex-1 min-w-0 flex items-center gap-1.5">
          <p className="text-base text-text-secondary truncate">{site.district || "—"}{site.state ? `, ${site.state}` : ""}</p>
          {site.latitude && site.longitude && (
            <button
              onClick={(e) => { e.stopPropagation(); window.open(`https://www.google.com/maps?q=${site.latitude},${site.longitude}`, "_blank"); }}
              className="w-5 h-5 rounded flex items-center justify-center shrink-0 text-text-muted hover:text-accent hover:bg-accent-light transition-colors cursor-pointer"
              title="Open in Google Maps"
            >
              <MapPin size={11} />
            </button>
          )}
        </div>

        {/* Type */}
        <div className="w-[100px] min-w-0 shrink-0 text-right">
          {site.site_type && <span className="text-xs font-medium text-text-muted bg-canvas px-2 py-0.5 rounded">{site.site_type}</span>}
        </div>
      </div>

      {/* Mobile: stacked */}
      <div className="flex lg:hidden items-start gap-3">
        <div
          onClick={(e) => { e.stopPropagation(); onSelect(); }}
          className={`w-4 h-4 rounded border-[1.5px] flex items-center justify-center cursor-pointer shrink-0 mt-0.5 ${
            selected ? "bg-accent border-accent" : "border-[#CBD5E1] bg-white"
          }`}
        >
          {selected && <span className="text-white text-2xs font-bold">✓</span>}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <p className="text-md font-semibold text-text-primary truncate">{site.name}</p>
            {site.code && <span className="text-xs font-mono text-text-muted shrink-0">{site.code}</span>}
          </div>
          {group && (
            <p className="text-sm text-accent font-medium mb-1 truncate">
              {group.name}
              {group.category && <span className="ml-1 text-2xs font-semibold uppercase text-text-muted">{group.category}</span>}
            </p>
          )}
          <div className="flex items-center gap-3 flex-wrap text-sm text-text-secondary">
            {editable ? <TechnicianCell site={site} people={people} editable /> : <span className="flex items-center gap-1"><User size={10} className="text-text-muted" /> {site.technician_name || "No tech"}</span>}
            {site.district && <span className="flex items-center gap-1"><MapPin size={10} className="text-text-muted" /> {site.district}</span>}
            {site.latitude && site.longitude && (
              <button
                onClick={(e) => { e.stopPropagation(); window.open(`https://www.google.com/maps?q=${site.latitude},${site.longitude}`, "_blank"); }}
                className="flex items-center gap-1 text-accent hover:underline cursor-pointer"
              >
                <ExternalLink size={10} /> Map
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Wide enough to show the list and a site side by side (the sidebar takes 250px).
const SIDE_BY_SIDE = "(min-width: 1100px)";
function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(SIDE_BY_SIDE).matches);
  useEffect(() => {
    const mq = window.matchMedia(SIDE_BY_SIDE);
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

// ── Compact card, for the narrow list beside an open site ──
function CompactSiteCard({ site, group, open, selected, onSelect, onClick, selectable }) {
  return (
    <div
      data-site-id={site.id}
      onClick={onClick}
      aria-current={open ? "true" : undefined}
      className={`flex items-start gap-3 rounded-[10px] border px-3 py-2.5 cursor-pointer transition-colors ${
        open ? "bg-accent-light/60 border-accent shadow-[0_0_0_1px_var(--color-accent)]" : "bg-white border-border hover:border-accent/30"
      }`}
    >
      {selectable && (
        <div
          onClick={(e) => { e.stopPropagation(); onSelect(); }}
          className={`w-4 h-4 mt-0.5 rounded border-[1.5px] flex items-center justify-center cursor-pointer shrink-0 ${selected ? "bg-accent border-accent" : "border-[#CBD5E1] bg-white"}`}
        >
          {selected && <span className="text-white text-2xs font-bold">✓</span>}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="text-md font-semibold text-text-primary truncate">{site.name}</p>
          {site.code && <span className="text-xs font-mono text-text-muted shrink-0">{site.code}</span>}
        </div>
        <p className="text-sm text-text-secondary truncate mt-0.5">
          {group?.name || "No circle"} · {site.technician_name || <span className="text-text-disabled">No technician</span>}
        </p>
      </div>
    </div>
  );
}

// ── Main Page ──
export default function ProjectSitesPage() {
  const navigate = useNavigate();
  const { id: projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const wide = useWide();
  const { vizUser } = useUser();

  const { data: allSites = [], isLoading } = useSites();
  const { data: allGroups = [] } = useGroups();
  const { data: project } = useGroup(projectId);

  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [showAssignGroup, setShowAssignGroup] = useState(false);
  const [showAssignTech, setShowAssignTech] = useState(false);
  const [showAddSite, setShowAddSite] = useState(false);
  const groupFilter = searchParams.get("group_id") || "";
  // List or map; the map takes most of a laptop screen, so the list comes first.
  const [view, setView] = useState(() => (localStorage.getItem("vizbot:sites-view") === "map" ? "map" : "list"));
  const chooseView = (v) => { setView(v); localStorage.setItem("vizbot:sites-view", v); };
  const canManage = can.manageSites(vizUser);

  const descIds = getDescendantIds(allGroups, projectId);
  const projectSites = allSites.filter((s) => descIds.includes(s.group_id));
  // Each circle's members: only they can look after the circle's sites.
  const circlesById = useGroupsById([...new Set(projectSites.map((s) => s.group_id).filter(Boolean))].sort());

  const groupFilterIds = groupFilter ? getDescendantIds(allGroups, groupFilter) : null;
  const activeGroup = groupFilter ? allGroups.find((g) => g.id === groupFilter) : null;

  const filtered = projectSites.filter((s) => {
    if (search) {
      const q = search.toLowerCase();
      if (!(s.name || "").toLowerCase().includes(q) && !(s.code || "").toLowerCase().includes(q) && !(s.district || "").toLowerCase().includes(q) && !(s.state || "").toLowerCase().includes(q) && !(s.technician_name || "").toLowerCase().includes(q)) return false;
    }
    if (groupFilterIds && !groupFilterIds.includes(s.group_id)) return false;
    return true;
  });

  // Groups a new site can go into: the lowest-level groups of this project,
  // narrowed to the group being viewed when there is one.
  const addScopeIds = groupFilterIds || descIds;
  const addGroups = allGroups.filter((g) => addScopeIds.includes(g.id) && g.id !== projectId && !allGroups.some((c) => c.parent_id === g.id));
  const addGroupId = activeGroup && addGroups.length === 1 && addGroups[0].id === activeGroup.id ? activeGroup.id : "";
  const canAddSite = can.manageSites(vizUser) && addGroups.length > 0;

  const groupMap = {};
  allGroups.forEach((g) => { groupMap[g.id] = g; });

  function toggleSelect(siteId) {
    setSelectedIds((prev) => prev.includes(siteId) ? prev.filter((x) => x !== siteId) : [...prev, siteId]);
  }

  const allSelected = filtered.length > 0 && selectedIds.length === filtered.length;

  // The site open beside the list (wide screens only). Kept in the address so
  // reloading, Back and shared links show the same site.
  const openSiteId = searchParams.get("site") || "";
  const panelOpen = wide && view === "list" && !!openSiteId;
  function openSite(siteId, { replace = false } = {}) {
    if (!wide) { navigate(`/projects/${projectId}/sites/${siteId}`); return; }
    setSearchParams((prev) => { const next = new URLSearchParams(prev); next.set("site", siteId); return next; }, { replace });
  }
  function closeSite() {
    setSearchParams((prev) => { const next = new URLSearchParams(prev); next.delete("site"); return next; });
  }

  // Keep the open site in view in the list, and let ↑/↓ and Esc move through it.
  useEffect(() => {
    if (!panelOpen) return;
    document.querySelector(`[data-site-id="${openSiteId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [panelOpen, openSiteId]);
  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target;
      if (t.closest?.("input, textarea, select, [contenteditable=true]")) return;
      if (document.querySelector(".fixed.inset-0.z-\\[90\\]")) return; // a dialog is open
      const i = filtered.findIndex((x) => x.id === openSiteId);
      if (e.key === "Escape") { closeSite(); }
      else if (e.key === "ArrowDown" && i < filtered.length - 1) { e.preventDefault(); openSite(filtered[i + 1].id, { replace: true }); }
      else if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); openSite(filtered[i - 1].id, { replace: true }); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <ProjectShell>
      <div className={panelOpen ? "px-6 py-6" : "max-w-[1200px] mx-auto px-6 lg:px-8 py-6"}>
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-4xl font-semibold text-text-primary tracking-[-0.5px]">
              {activeGroup ? activeGroup.name : "Sites"}
              {activeGroup && <span className="text-lg font-normal text-text-secondary ml-2">— Sites</span>}
            </h1>
            <p className="text-md text-text-secondary mt-1">{filtered.length} site{filtered.length !== 1 ? "s" : ""}</p>
          </div>
          {canAddSite && (
            <Button size="sm" className="gap-1.5 shrink-0" onClick={() => setShowAddSite(true)}>
              <Plus size={13} /> Add site
            </Button>
          )}
        </div>

        {/* Search + controls */}
        <div className="flex items-center gap-2.5 mb-4 flex-wrap">
          <div className="relative w-full sm:w-auto">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sites, codes, districts, states, technicians..." className="h-[34px] pl-[34px] pr-3 w-full sm:w-[380px] bg-white border border-border rounded-lg text-md outline-none focus:border-accent transition-colors" />
          </div>
          {can.manageSites(vizUser) && filtered.length > 0 && (
            <button
              onClick={() => { if (allSelected) setSelectedIds([]); else setSelectedIds(filtered.map((s) => s.id)); }}
              className="h-[34px] px-3 rounded-lg border border-border bg-white text-base font-medium text-text-secondary hover:bg-canvas cursor-pointer transition-colors"
            >
              {allSelected ? "Deselect all" : "Select all"}
            </button>
          )}
          {(search || groupFilter) && (
            <button onClick={() => { setSearch(""); navigate(`/projects/${projectId}/sites`, { replace: true }); }} className="text-base text-text-muted hover:text-text-secondary cursor-pointer">Clear filters</button>
          )}
          {filtered.length > 0 && (
            <div role="tablist" aria-label="View" className="ml-auto flex items-center p-0.5 rounded-lg border border-border bg-white">
              {[["list", <List size={13} />, "List"], ["map", <MapIcon size={13} />, "Map"]].map(([v, icon, label]) => (
                <button key={v} role="tab" aria-selected={view === v} onClick={() => chooseView(v)} className={`h-[30px] px-3 flex items-center gap-1.5 rounded-md text-base font-medium cursor-pointer transition-colors ${view === v ? "bg-[#1A1A1A] text-white" : "text-text-secondary hover:bg-canvas"}`}>
                  {icon} {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* The sites in view, on a map */}
        {!isLoading && filtered.length > 0 && view === "map" && (
          <Suspense fallback={<div className="mb-4 h-[300px] sm:h-[420px] bg-white border border-border rounded-[14px]" />}>
            <SitesMap sites={filtered} routeSites={projectSites} onOpenSite={(siteId) => { if (wide) chooseView("list"); openSite(siteId); }} />
          </Suspense>
        )}

        {/* Site cards */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={16} className="animate-spin text-text-muted" /></div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-border rounded-[14px] py-16 text-center">
            <MapPin size={24} className="text-text-disabled mx-auto mb-3" />
            <p className="text-lg text-text-muted">{search ? "No sites match your search" : activeGroup ? `No sites in ${activeGroup.name} yet` : "No sites in this project yet"}</p>
            {canAddSite && !search && (
              <Button variant="secondary" size="sm" className="gap-1.5 mt-4" onClick={() => setShowAddSite(true)}>
                <Plus size={13} /> Add site
              </Button>
            )}
          </div>
        ) : view === "list" && panelOpen ? (
          <div className="flex items-start gap-4">
            <div className="w-[340px] shrink-0 grid gap-1.5" aria-label="Sites">
              {filtered.map((site) => (
                <CompactSiteCard
                  key={site.id}
                  site={site}
                  group={site.group_id ? groupMap[site.group_id] : null}
                  open={site.id === openSiteId}
                  selectable={canManage}
                  selected={selectedIds.includes(site.id)}
                  onSelect={() => toggleSelect(site.id)}
                  onClick={() => openSite(site.id)}
                />
              ))}
              {canManage && selectedIds.length > 0 && <div className="h-20" />}
            </div>
            <aside aria-label="Site" className="flex-1 min-w-0 sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto bg-white border border-border rounded-[14px] shadow-[0_2px_12px_rgba(0,0,0,0.04)]">
              <SiteDetail key={openSiteId} projectId={projectId} siteId={openSiteId} variant="panel" onClose={closeSite} />
            </aside>
          </div>
        ) : view === "list" && (
          <>
          <div className="hidden lg:flex items-center gap-4 px-4 mb-1">
            <div className="w-4 shrink-0" />
            <span className="w-[200px] shrink-0 text-xs font-semibold text-text-muted uppercase tracking-[0.04em]">Site</span>
            <span className="w-[180px] shrink-0 text-xs font-semibold text-text-muted uppercase tracking-[0.04em]">Group</span>
            <span className="w-[170px] shrink-0 text-xs font-semibold text-text-muted uppercase tracking-[0.04em]">Technician</span>
            <span className="flex-1 text-xs font-semibold text-text-muted uppercase tracking-[0.04em]">Location</span>
            <span className="w-[100px] shrink-0 text-xs font-semibold text-text-muted uppercase tracking-[0.04em] text-right">Type</span>
          </div>
          <div className="grid gap-1.5">
            {filtered.map((site) => (
              <SiteCard
                key={site.id}
                site={site}
                group={site.group_id ? groupMap[site.group_id] : null}
                selected={selectedIds.includes(site.id)}
                onSelect={() => toggleSelect(site.id)}
                onClick={() => openSite(site.id)}
                people={peopleForSites([site], circlesById)}
                editable={canManage}
              />
            ))}
          </div>
          {canManage && selectedIds.length > 0 && <div className="h-20" />}
          </>
        )}
      </div>

      {/* Selection bar: pinned to the bottom so it is in view wherever the ticked sites are */}
      {canManage && selectedIds.length > 0 && (
        <div className="fixed z-40 bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[640px] flex flex-wrap items-center gap-2 sm:gap-3 bg-[#1A1A1A] text-white rounded-[12px] px-4 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.25)]">
          <span className="text-base font-medium">{selectedIds.length} site{selectedIds.length !== 1 ? "s" : ""} selected</span>
          <div className="flex-1" />
          <Button size="sm" className="bg-white text-[#1A1A1A] hover:bg-white/90 h-[30px] text-sm" onClick={() => setShowAssignTech(true)}>Change technician</Button>
          <Button size="sm" className="bg-transparent border border-[#666] text-white hover:bg-white/10 h-[30px] text-sm" onClick={() => setShowAssignGroup(true)}>Move to group</Button>
          <button onClick={() => setSelectedIds([])} className="text-[#999] hover:text-white cursor-pointer text-base">Clear</button>
        </div>
      )}

      <AssignGroupModal
        open={showAssignGroup}
        onClose={() => { setShowAssignGroup(false); setSelectedIds([]); }}
        siteIds={selectedIds}
        groups={allGroups.filter((g) => descIds.includes(g.id) && g.id !== projectId)}
        projectId={projectId}
      />
      <AssignTechModal
        open={showAssignTech}
        onClose={() => { setShowAssignTech(false); setSelectedIds([]); }}
        siteIds={selectedIds}
        people={peopleForSites(projectSites.filter((s) => selectedIds.includes(s.id)), circlesById)}
      />
      <SiteFormModal
        open={showAddSite}
        onClose={() => setShowAddSite(false)}
        groups={addGroups}
        groupId={addGroupId}
        sites={allSites}
        opcos={project?.opcos || []}
      />
    </ProjectShell>
  );
}
