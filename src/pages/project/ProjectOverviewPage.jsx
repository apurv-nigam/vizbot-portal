import { useNavigate, useParams } from "react-router-dom";
import { Loader2, MapPin, RotateCcw, Plus, ChevronRight, Calendar, AlertTriangle, Workflow, Briefcase } from "lucide-react";
import { useGroup, useGroups, useSites, useJobs, useJobStats, useJobStatsForGroups, useWorkflows } from "@/lib/queries";
import { useUser } from "@/auth/UserProvider";
import { can, getMyGroupRole } from "@/lib/permissions";
import { getChildren, getDescendantIds, getCircleName } from "@/lib/constants";
import ProjectShell from "@/components/ProjectShell";
import JobCard from "@/components/JobCard";
import { Button } from "@/components/ui/button";

const RECENT_JOBS_LIMIT = 6;

// ── Small Components ──

function MetricCard({ label, value, sub, accent, icon: Icon, onClick }) {
  return (
    <div
      onClick={onClick}
      className={`bg-white border border-border rounded-[14px] px-5 py-4 ${onClick ? "cursor-pointer hover:border-accent/30 transition-colors" : ""}`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-semibold text-text-muted uppercase tracking-[0.05em] mb-1.5">{label}</p>
          <p className={`text-6xl font-bold tracking-[-1.5px] leading-none ${accent || "text-text-primary"}`}>{value}</p>
          {sub && <p className="text-sm text-text-muted mt-1.5">{sub}</p>}
        </div>
        {Icon && (
          <div className="w-9 h-9 rounded-xl bg-canvas flex items-center justify-center shrink-0">
            <Icon size={16} className="text-text-muted" />
          </div>
        )}
      </div>
    </div>
  );
}

function StatTile({ label, value, loading, onClick }) {
  const body = (
    <>
      {loading
        ? <span className="block h-8 w-10 rounded-md bg-canvas animate-pulse" />
        : <span className="block text-4xl font-bold tracking-[-1px] leading-none text-text-primary tabular-nums">{value}</span>}
      <span className="flex items-center gap-1 mt-1.5 text-sm font-medium text-text-muted group-hover/tile:text-accent transition-colors">
        {label}{onClick && <ChevronRight size={13} className="opacity-0 -translate-x-1 group-hover/tile:opacity-100 group-hover/tile:translate-x-0 transition-all" />}
      </span>
    </>
  );
  if (!onClick) return <div className="flex-1 px-3 py-2.5">{body}</div>;
  return (
    <button onClick={onClick} className="group/tile flex-1 text-left px-3 py-2.5 rounded-[10px] hover:bg-surface-hover cursor-pointer transition-colors">
      {body}
    </button>
  );
}

function CircleCard({ name, subtitle, sites, jobs, muted, onSites, onJobs }) {
  const loading = jobs === undefined;
  return (
    <div className="bg-white border border-border rounded-[12px] p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04),0_1px_2px_rgba(0,0,0,0.02)] flex flex-col">
      {/* Identity */}
      <div className="flex items-center gap-3 px-1 mb-3">
        <div className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${muted ? "bg-canvas text-text-muted" : "bg-accent-light text-accent"}`}>
          <MapPin size={16} />
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold tracking-[-0.15px] text-text-primary truncate" title={name}>{name}</p>
          {subtitle && <p className="text-xs text-text-muted truncate">{subtitle}</p>}
        </div>
      </div>

      {/* Counts */}
      <div className="flex gap-1 -mx-1">
        <StatTile label="Sites" value={sites} onClick={onSites} />
        <StatTile label="Jobs" value={jobs} loading={loading} onClick={onJobs} />
      </div>
    </div>
  );
}

// ── Main Page ──

export default function ProjectOverviewPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { vizUser } = useUser();

  const { data: project, isLoading } = useGroup(id);
  const { data: allGroups = [] } = useGroups();
  const { data: allSites = [] } = useSites();
  const { data: stats } = useJobStats({ group_id: id });
  // The API returns jobs newest first, so the first page is the most recent.
  const { data: jobsData } = useJobs({ group_id: id, limit: RECENT_JOBS_LIMIT });
  const recentJobs = jobsData?.items || [];
  const myGroupRole = getMyGroupRole(project, vizUser);
  const circleGroups = getChildren(allGroups, id);
  const circleStats = useJobStatsForGroups(circleGroups.map((c) => c.id));
  const { data: workflows = [] } = useWorkflows({ project_id: id });

  if (isLoading) {
    return <ProjectShell><div className="flex items-center justify-center py-32"><Loader2 size={16} className="animate-spin text-text-muted" /></div></ProjectShell>;
  }

  // Circles are the project's direct child groups; each counts the sites in it and its zones/clusters.
  const circles = circleGroups.map((circle) => {
    const ids = new Set(getDescendantIds(allGroups, circle.id));
    const zoneCount = getChildren(allGroups, circle.id).length;
    return {
      ...circle,
      subtitle: [zoneCount ? `${zoneCount} zone${zoneCount !== 1 ? "s" : ""}` : null, circle.manager_name].filter(Boolean).join(" · "),
      siteCount: allSites.filter((s) => ids.has(s.group_id)).length,
      jobCount: circleStats[circle.id]?.total, // undefined while loading
    };
  }).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const siteCount = allSites.filter((s) => getDescendantIds(allGroups, id).includes(s.group_id)).length;
  const totalJobs = stats?.total || 0;

  // Sites and jobs attached to the project itself rather than to a circle
  const unassignedSiteCount = allSites.filter((s) => s.group_id === id).length;
  const circleJobsLoaded = stats && circles.every((c) => c.jobCount !== undefined);
  const unassignedJobCount = circleJobsLoaded ? Math.max(0, totalJobs - circles.reduce((n, c) => n + c.jobCount, 0)) : undefined;

  const workflowNameById = Object.fromEntries(workflows.map((w) => [w.id, w.name]));

  return (
    <ProjectShell>
      <div className="max-w-[1060px] mx-auto px-6 lg:px-8 py-6 space-y-5">

        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-4xl font-semibold text-text-primary tracking-[-0.5px]">{project?.name}</h1>
            <p className="text-md text-text-secondary mt-0.5">
              {project?.manager_name ? `Managed by ${project.manager_name}` : "Project overview"}
              {project?.member_count ? ` · ${project.member_count} members` : ""}
            </p>
          </div>
          {can.createJob(vizUser, myGroupRole) && (
            <Button size="sm" className="gap-1.5" onClick={() => navigate(`/projects/${id}/jobs/new`)}>
              <Plus size={13} /> Create Job
            </Button>
          )}
        </div>

        {/* Sites per circle */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-text-primary">Circles</h2>
            <button onClick={() => navigate(`/projects/${id}/sites`)} className="text-sm font-medium text-accent cursor-pointer hover:underline">
              {siteCount} site{siteCount !== 1 ? "s" : ""} total
            </button>
          </div>
          {circles.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <MetricCard label="Sites" value={siteCount} icon={MapPin} onClick={() => navigate(`/projects/${id}/sites`)} />
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
              {circles.map((c) => (
                <CircleCard
                  key={c.id}
                  name={c.name}
                  subtitle={c.subtitle}
                  sites={c.siteCount}
                  jobs={c.jobCount}
                  onSites={() => navigate(`/projects/${id}/sites?group_id=${c.id}`)}
                  onJobs={() => navigate(`/projects/${id}/jobs?group_id=${c.id}`)}
                />
              ))}
              {(unassignedSiteCount > 0 || unassignedJobCount > 0) && (
                <CircleCard
                  muted
                  name="No circle"
                  subtitle="Not placed in any circle yet"
                  sites={unassignedSiteCount}
                  jobs={unassignedJobCount}
                />
              )}
            </div>
          )}
        </div>

        {/* Recent Jobs */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-text-primary">Recent Jobs</h2>
            {recentJobs.length > 0 && (
              <button onClick={() => navigate(`/projects/${id}/jobs`)} className="flex items-center gap-0.5 text-sm font-medium text-accent cursor-pointer hover:underline">
                View all <ChevronRight size={13} />
              </button>
            )}
          </div>
          {recentJobs.length === 0 ? (
            <div className="bg-white border border-border rounded-[12px] py-10 px-6 text-center">
              <div className="w-11 h-11 rounded-[12px] bg-accent-light text-accent flex items-center justify-center mx-auto mb-3"><Briefcase size={18} /></div>
              <p className="text-md font-semibold text-text-primary">No jobs yet</p>
              <p className="text-sm text-text-muted mt-1">Jobs you create for this project will appear here.</p>
              {can.createJob(vizUser, myGroupRole) && (
                <Button size="sm" className="gap-1.5 mt-4" onClick={() => navigate(`/projects/${id}/jobs/new`)}><Plus size={13} /> Create Job</Button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {recentJobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  circleName={job.site_id ? getCircleName(allGroups, allSites, id, job.site_id) : null}
                  workflowName={workflowNameById[job.workflow_id]}
                  onClick={() => navigate(`/projects/${id}/jobs/${job.id}`)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </ProjectShell>
  );
}
