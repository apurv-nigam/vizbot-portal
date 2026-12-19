import { useState, useRef, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Plus, Search, Loader2, ChevronDown, Briefcase, RotateCcw,
  User, MapPin, Calendar, CheckCircle2, Clock, Circle, Eye, AlertTriangle, X, Trash2,
} from "lucide-react";
import { useJobsInfinite, useWorkflows, useGroup, useGroups } from "@/lib/queries";
import { useUser } from "@/auth/UserProvider";
import { can, getMyGroupRole } from "@/lib/permissions";
import { STATUS_OPTIONS } from "@/lib/constants";
import ProjectShell from "@/components/ProjectShell";
import JobCard from "@/components/JobCard";
import DeleteJobsDialog from "@/components/JobActions/DeleteJobsDialog";
import { Button } from "@/components/ui/button";

export default function ProjectJobsPage() {
  const navigate = useNavigate();
  const { id: projectId } = useParams();
  const { vizUser } = useUser();
  const { data: project } = useGroup(projectId);
  const myGroupRole = getMyGroupRole(project, vizUser);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [workflowFilter, setWorkflowFilter] = useState("");
  const sentinelRef = useRef(null);
  const canDelete = can.deleteJobs(vizUser);
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState(null);

  // Optional ?group_id= narrows the list to one circle/zone/cluster (e.g. from the Overview circle cards)
  const [searchParams, setSearchParams] = useSearchParams();
  const groupFilter = searchParams.get("group_id") || "";
  const { data: allGroups = [] } = useGroups();
  const groupFilterName = groupFilter ? allGroups.find((g) => g.id === groupFilter)?.name : null;
  function clearGroupFilter() {
    const next = new URLSearchParams(searchParams);
    next.delete("group_id");
    setSearchParams(next, { replace: true });
  }

  const filters = { group_id: groupFilter || projectId };
  if (statusFilter) filters.status = statusFilter;
  if (workflowFilter) filters.workflow_id = workflowFilter;
  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useJobsInfinite(filters);
  const { data: workflows = [] } = useWorkflows({ project_id: projectId });

  const workflowNameById = Object.fromEntries(workflows.map((w) => [w.id, w.name]));

  const jobs = data?.items || [];
  const totalCount = data?.total || 0;

  // Preload next page when sentinel is visible (5 items before end)
  useEffect(() => {
    if (!sentinelRef.current || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) fetchNextPage(); },
      { rootMargin: "200px" }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const filtered = jobs.filter((j) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (j.title || "").toLowerCase().includes(q) || (j.site_name || "").toLowerCase().includes(q) || (j.assigned_to_name || "").toLowerCase().includes(q);
  });

  // Only jobs still in the list count as selected (filters, search and deletes can remove them).
  const selected = filtered.filter((j) => selectedIds.includes(j.id));
  const allSelected = filtered.length > 0 && selected.length === filtered.length;
  const toggle = (id) => setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <ProjectShell>
      <div className="max-w-[1200px] mx-auto px-6 lg:px-8 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-4xl font-semibold text-text-primary tracking-[-0.5px]">Jobs</h1>
            <p className="text-md text-text-secondary mt-1">{totalCount} job{totalCount !== 1 ? "s" : ""} in {groupFilter ? (groupFilterName || "this group") : "this project"}</p>
          </div>
          {can.createJob(vizUser, myGroupRole) && (
            <Button size="sm" className="gap-1.5" onClick={() => navigate(`/projects/${projectId}/jobs/new`)}>
              <Plus size={13} /> Create Job
            </Button>
          )}
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2.5 mb-4 flex-wrap">
          {groupFilter && (
            <span className="inline-flex items-center gap-1.5 h-[34px] pl-3 pr-2 rounded-lg bg-accent-light text-accent text-md font-medium">
              <MapPin size={13} /> {groupFilterName || "Group"}
              <button onClick={clearGroupFilter} aria-label="Show all jobs in project" className="p-0.5 rounded hover:bg-white/60 cursor-pointer"><X size={13} /></button>
            </span>
          )}
          <div className="relative w-full sm:w-auto">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search jobs, sites, assignees..." className="h-[34px] pl-[34px] pr-3 w-full sm:w-[300px] bg-white border border-border rounded-lg text-md outline-none focus:border-accent transition-colors" />
          </div>
          {workflows.length > 0 && (
            <div className="relative flex-1 min-w-[140px] sm:flex-none sm:max-w-[240px]">
              <select value={workflowFilter} onChange={(e) => setWorkflowFilter(e.target.value)} className="appearance-none w-full h-[34px] pl-3 pr-7 border border-border rounded-lg bg-white text-md cursor-pointer outline-none focus:border-accent">
                <option value="">All Workflows</option>
                {workflows.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
              <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
            </div>
          )}
          <div className="relative flex-1 min-w-[140px] sm:flex-none sm:max-w-[240px]">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="appearance-none w-full h-[34px] pl-3 pr-7 border border-border rounded-lg bg-white text-md cursor-pointer outline-none focus:border-accent">
              {STATUS_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
            <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
          </div>
          {(search || statusFilter || workflowFilter) && (
            <button onClick={() => { setSearch(""); setStatusFilter(""); setWorkflowFilter(""); }} className="text-base text-text-muted hover:text-text-secondary cursor-pointer">Clear filters</button>
          )}
          {canDelete && filtered.length > 0 && (
            <Button variant="secondary" size="sm" onClick={() => setSelectedIds(allSelected ? [] : filtered.map((j) => j.id))}>
              {allSelected ? "Deselect all" : hasNextPage ? `Select the ${filtered.length} shown` : "Select all"}
            </Button>
          )}
          <span className="text-base text-text-muted ml-auto">{filtered.length} results</span>
        </div>

        {notice && (
          <div role="status" className="mb-3 flex items-center gap-2 bg-[#ECFDF5] border border-[#16A34A]/20 text-[#15803D] rounded-[10px] px-4 py-2.5 text-[14px] font-medium">
            <CheckCircle2 size={15} /> {notice}
          </div>
        )}

        {/* Appears once jobs are ticked; stays in view while scrolling a long list */}
        {canDelete && selected.length > 0 && (
          <div role="region" aria-label="Selected jobs" className="sticky top-2 z-20 mb-3 flex flex-wrap items-center gap-3 bg-[#1E293B] text-white rounded-[12px] pl-4 pr-2.5 py-2 shadow-[0_8px_24px_rgba(15,23,42,0.25)]">
            <span className="text-[14px] font-medium">{selected.length} job{selected.length !== 1 ? "s" : ""} selected</span>
            <button onClick={() => setSelectedIds([])} className="text-[14px] text-white/70 hover:text-white cursor-pointer">Clear</button>
            <Button variant="destructive" size="sm" className="gap-1.5 ml-auto" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={13} /> Delete
            </Button>
          </div>
        )}

        {/* Content */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={16} className="animate-spin text-text-muted" /></div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-border rounded-[14px] py-16 text-center">
            <Briefcase size={24} className="text-text-disabled mx-auto mb-3" />
            <p className="text-lg text-text-muted">{search || statusFilter || workflowFilter ? "No jobs match your filters" : "No jobs in this project yet"}</p>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {filtered.map((job, i) => (
                <div key={job.id} ref={i === filtered.length - 5 ? sentinelRef : undefined} className="flex items-stretch gap-2">
                  {canDelete && (
                    <label className={`w-11 shrink-0 flex items-center justify-center rounded-[14px] border cursor-pointer transition-colors ${selectedIds.includes(job.id) ? "bg-accent-light border-accent" : "bg-white border-border hover:border-border-hover"}`}>
                      <input
                        type="checkbox" aria-label={`Select ${job.title}`}
                        checked={selectedIds.includes(job.id)} onChange={() => toggle(job.id)}
                        className="w-[18px] h-[18px] cursor-pointer accent-[var(--color-accent)]"
                      />
                    </label>
                  )}
                  <div className="flex-1 min-w-0">
                    <JobCard
                      job={job}
                      workflowName={workflowNameById[job.workflow_id]}
                      onClick={() => navigate(`/projects/${projectId}/jobs/${job.id}`)}
                    />
                  </div>
                </div>
              ))}
            </div>
            {isFetchingNextPage && (
              <div className="flex items-center justify-center py-6">
                <Loader2 size={16} className="animate-spin text-text-muted" />
              </div>
            )}
            {!hasNextPage && jobs.length > 0 && (
              <p className="text-center text-sm text-text-muted py-4">Showing all {totalCount} jobs</p>
            )}
          </>
        )}
      </div>

      <DeleteJobsDialog
        open={confirmDelete}
        jobs={selected}
        onClose={() => setConfirmDelete(false)}
        onDeleted={(count) => {
          setConfirmDelete(false);
          setSelectedIds([]);
          setNotice(`${count} job${count !== 1 ? "s" : ""} deleted`);
          setTimeout(() => setNotice(null), 4000);
        }}
      />
    </ProjectShell>
  );
}
