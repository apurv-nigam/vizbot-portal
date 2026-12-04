import { useState, useRef, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Plus, Search, Loader2, ChevronDown, Briefcase, RotateCcw,
  User, MapPin, Calendar, CheckCircle2, Clock, Circle, Eye, AlertTriangle, X,
} from "lucide-react";
import { useJobsInfinite, useWorkflows, useGroup, useGroups, useSites } from "@/lib/queries";
import { useUser } from "@/auth/UserProvider";
import { can, getMyGroupRole } from "@/lib/permissions";
import { STATUS_OPTIONS, getCircleName } from "@/lib/constants";
import ProjectShell from "@/components/ProjectShell";
import JobCard from "@/components/JobCard";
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

  const { data: allSites = [] } = useSites();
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
          <span className="text-base text-text-muted ml-auto">{filtered.length} results</span>
        </div>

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
                <div key={job.id} ref={i === filtered.length - 5 ? sentinelRef : undefined}>
                  <JobCard
                    job={job}
                    circleName={job.site_id ? getCircleName(allGroups, allSites, projectId, job.site_id) : null}
                    workflowName={workflowNameById[job.workflow_id]}
                    onClick={() => navigate(`/projects/${projectId}/jobs/${job.id}`)}
                  />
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
    </ProjectShell>
  );
}
