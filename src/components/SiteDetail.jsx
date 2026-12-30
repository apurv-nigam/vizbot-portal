import SiteInventoryCard from "@/components/SiteInventoryCard";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft, Loader2, MapPin, Hash, Building2, User, Calendar,
  CheckCircle2, Clock, Circle, Eye, RotateCcw, Plus, ChevronRight,
  AlertTriangle, Briefcase, Pencil, Radio, X, Maximize2,
} from "lucide-react";
import { useSite, useSites, useJobs, useWorkflows, useGroup, useGroups } from "@/lib/queries";
import { askedTasks } from "@/components/WorkflowBuilder/model";
import { useUser } from "@/auth/UserProvider";
import { can, getMyGroupRole } from "@/lib/permissions";
import { STATUS_CONFIG, getDescendantIds } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import SiteFormModal from "@/components/SiteFormModal";

const STATUS_ICONS = {
  pending: Circle,
  in_progress: Clock,
  submitted: Eye,
  reviewed: CheckCircle2,
};

// No review step for now: a submitted job is finished. Older jobs may still say "reviewed".
const isDone = (j) => j.status === "submitted" || j.status === "reviewed";

const STATUS_COLORS = {
  reviewed: "#16A34A",
  submitted: "#CA8A04",
  in_progress: "#2563EB",
  pending: "var(--color-text-disabled)",
};

function InfoPill({ icon: Icon, label, value }) {
  if (!value) return null;
  return (
    <div className="inline-flex items-center gap-1.5 bg-white border border-border rounded-lg px-3 py-2">
      <Icon size={13} className="text-text-muted shrink-0" />
      <div className="min-w-0">
        <p className="text-xs text-text-muted leading-tight">{label}</p>
        <p className="text-md font-medium text-text-primary leading-tight">{value}</p>
      </div>
    </div>
  );
}

function TimelineEntry({ job, navigate, projectId, workflowName }) {
  const sc = STATUS_CONFIG[job.status] || STATUS_CONFIG.pending;
  const StatusIcon = STATUS_ICONS[job.status] || Circle;
  const isOverdue = !isDone(job) && job.due_date && new Date(job.due_date) < new Date();
  const dueStr = job.due_date ? new Date(job.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : null;
  const createdStr = new Date(job.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  return (
    <div
      onClick={() => navigate(`/projects/${projectId}/jobs/${job.id}`)}
      className="flex gap-4 cursor-pointer group"
    >
      {/* Timeline dot + line */}
      <div className="flex flex-col items-center pt-1">
        <div className="w-3 h-3 rounded-full border-2 shrink-0" style={{ borderColor: STATUS_COLORS[job.status], background: isDone(job) ? STATUS_COLORS[job.status] : "white" }} />
        <div className="w-px flex-1 bg-border mt-1" />
      </div>

      {/* Content */}
      <div className="flex-1 pb-6 min-w-0">
        <div className="bg-white border border-border rounded-[12px] p-4 group-hover:border-accent/30 group-hover:shadow-[0_2px_12px_rgba(0,0,0,0.04)] transition-all">
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="min-w-0">
              <p className="text-md font-semibold text-text-primary group-hover:text-accent transition-colors truncate">{job.title}</p>
              {workflowName && (
                <p className="text-sm text-text-muted mt-0.5">{workflowName}</p>
              )}
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold shrink-0" style={{ color: sc.color, background: sc.bg }}>
              <StatusIcon size={10} /> {sc.label}
            </span>
          </div>

          <div className="flex items-center gap-4 text-sm text-text-muted flex-wrap">
            <span className="flex items-center gap-1">
              <User size={10} /> {job.assigned_to_name || "Unassigned"}
            </span>
            <span className="flex items-center gap-1">
              <Calendar size={10} /> {createdStr}
            </span>
            {dueStr && (
              <span className={`flex items-center gap-1 ${isOverdue ? "text-[#DC2626] font-semibold" : ""}`}>
                {isOverdue && <AlertTriangle size={10} />}
                Due {dueStr}
              </span>
            )}
            {job.rework_count > 0 && (
              <span className="flex items-center gap-1 text-[#CA8A04] font-semibold">
                <RotateCcw size={10} /> Rework {job.rework_count}x
              </span>
            )}
          </div>

          {/* Submission progress */}
          {job.capture_config?.tasks && (
            (() => {
              const submissions = job.submissions || {};
              const tasks = askedTasks(job.capture_config.tasks, submissions);
              const totalFields = tasks.reduce((sum, t) => sum + (t.fields?.length || 0), 0);
              const filled = tasks.reduce((sum, t) => {
                const td = submissions[t.id] || {};
                return sum + (t.fields || []).filter(f => { const v = td[f.id]; return v !== undefined && v !== null && v !== ""; }).length;
              }, 0);
              if (totalFields === 0) return null;
              const pct = Math.round((filled / totalFields) * 100);
              return (
                <div className="mt-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-text-muted">{filled}/{totalFields} fields</span>
                    <span className="text-xs font-semibold text-text-primary">{pct}%</span>
                  </div>
                  <div className="h-1 bg-canvas rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: pct === 100 ? "#16A34A" : "var(--color-accent)" }} />
                  </div>
                </div>
              );
            })()
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Everything about one site: details, job counts, equipment, workflows and jobs.
 * - variant "page": the full site page, with a link back to the sites list.
 * - variant "panel": beside the sites list, with Close and Open full page.
 */
export default function SiteDetail({ projectId, siteId, variant = "page", onClose }) {
  const navigate = useNavigate();
  const { vizUser } = useUser();
  const panel = variant === "panel";

  const { data: site, isLoading: siteLoading } = useSite(siteId);
  const { data: project } = useGroup(projectId);
  const { data: allSites = [] } = useSites();
  const { data: allGroups = [] } = useGroups();
  // false, or which part of the edit form to open at ("details" or "equipment").
  const [editing, setEditing] = useState(false);
  const { data: jobsData, isLoading: jobsLoading } = useJobs({ site_id: siteId, limit: 200 });
  const jobs = jobsData?.items || [];
  const { data: workflows = [] } = useWorkflows({ project_id: projectId });

  const myGroupRole = getMyGroupRole(project, vizUser);
  // The circles a site can be moved between: the lowest-level groups of this project.
  const projectGroupIds = getDescendantIds(allGroups, projectId);
  const circles = allGroups.filter((g) => projectGroupIds.includes(g.id) && g.id !== projectId && !allGroups.some((c) => c.parent_id === g.id));
  const basePath = `/projects/${projectId}`;

  const workflowMap = {};
  workflows.forEach((w) => { workflowMap[w.id] = w.name; });

  if (siteLoading) {
    return <div className={`flex items-center justify-center ${panel ? "py-24" : "py-32"}`}><Loader2 size={16} className="animate-spin text-text-muted" /></div>;
  }

  if (!site) {
    return (
      <div className="max-w-[600px] mx-auto text-center py-20">
        <p className="text-lg text-[#DC2626] mb-4">Site not found</p>
        {panel
          ? <Button variant="secondary" onClick={onClose}>Close</Button>
          : <Button variant="secondary" onClick={() => navigate(`${basePath}/sites`)}>Back to Sites</Button>}
      </div>
    );
  }

  // Sort jobs by created_at descending (newest first)
  const sortedJobs = [...jobs].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

  // Group jobs by month
  const jobsByMonth = {};
  sortedJobs.forEach((j) => {
    const d = new Date(j.created_at);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (!jobsByMonth[key]) jobsByMonth[key] = { label, jobs: [] };
    jobsByMonth[key].jobs.push(j);
  });
  const months = Object.keys(jobsByMonth).sort().reverse();

  // Stats
  const notStarted = jobs.filter((j) => j.status === "pending").length;
  const inProgress = jobs.filter((j) => j.status === "in_progress").length;
  const submitted = jobs.filter(isDone).length;
  const overdue = jobs.filter((j) => !isDone(j) && j.due_date && new Date(j.due_date) < new Date()).length;

  // Workflow coverage
  const workflowJobs = {};
  jobs.forEach((j) => {
    if (!j.workflow_id) return;
    if (!workflowJobs[j.workflow_id]) workflowJobs[j.workflow_id] = [];
    workflowJobs[j.workflow_id].push(j);
  });

  // One row per workflow for the Workflow Coverage section (table on wide screens, cards on phones)
  const coverageRows = Object.entries(workflowJobs).map(([wfId, wfJobs]) => {
    const latest = [...wfJobs].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
    return {
      id: wfId,
      name: workflowMap[wfId] || "Unknown Workflow",
      runs: wfJobs.length,
      submitted: wfJobs.filter(isDone).length,
      lastRun: new Date(latest.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      sc: STATUS_CONFIG[latest.status] || STATUS_CONFIG.pending,
      Icon: STATUS_ICONS[latest.status] || Circle,
    };
  });

  return (
    <>
      <div className={`@container ${panel ? "px-5 py-5" : "max-w-[820px] mx-auto px-6 lg:px-8 py-6"}`}>

        {/* Back to the list, or the panel's own controls */}
        {panel ? (
          <div className="flex items-center justify-end gap-1 -mt-1 -mr-1 mb-1">
            <button onClick={() => navigate(`${basePath}/sites/${site.id}`)} title="Open full page" className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-base font-medium text-text-muted hover:text-text-primary hover:bg-canvas cursor-pointer">
              <Maximize2 size={13} /> Open full page
            </button>
            <button onClick={onClose} aria-label="Close" title="Close (Esc)" className="w-8 h-8 flex items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-canvas cursor-pointer">
              <X size={16} />
            </button>
          </div>
        ) : (
          <button onClick={() => navigate(`${basePath}/sites`)} className="flex items-center gap-1.5 text-md font-medium text-text-muted hover:text-text-secondary transition-colors cursor-pointer mb-5">
            <ArrowLeft size={14} /> Sites
          </button>
        )}

        {/* Site Header */}
        <div className="mb-6">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h1 className={`${panel ? "text-3xl" : "text-4xl"} font-bold text-text-primary tracking-[-0.3px] break-words`}>{site.name}</h1>
              {site.code && <p className="text-lg font-mono text-text-muted mt-0.5">{site.code}</p>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {can.manageSites(vizUser) && (
                <Button variant="secondary" size="sm" className="gap-1.5" onClick={() => setEditing("details")}>
                  <Pencil size={13} /> Edit
                </Button>
              )}
              {can.createJob(vizUser, myGroupRole) && (
                <Button size="sm" className="gap-1.5" onClick={() => navigate(`${basePath}/jobs/new?site_id=${site.id}`)}>
                  <Plus size={13} /> Create Job
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <InfoPill icon={Building2} label="Type" value={site.site_type} />
            <InfoPill icon={MapPin} label="Location" value={[site.district, site.state].filter(Boolean).join(", ")} />
            <InfoPill icon={User} label="Technician" value={site.technician_name} />
            <InfoPill icon={Radio} label="Operators" value={(site.metadata?.opcos || []).join(", ")} />
            {site.latitude && site.longitude && (
              <InfoPill icon={MapPin} label="Coordinates" value={`${site.latitude.toFixed(4)}, ${site.longitude.toFixed(4)}`} />
            )}
          </div>
          {site.address && <p className="mt-3 text-base text-text-secondary"><span className="text-text-muted">Address: </span>{site.address}</p>}
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-3 @lg:grid-cols-5 gap-2.5 mb-6">
          <div className="bg-white border border-border rounded-[10px] px-3 py-2.5 text-center">
            <p className="text-3xl font-bold text-text-primary tracking-[-1px] leading-none">{jobs.length}</p>
            <p className="text-xs text-text-muted mt-1">Total Jobs</p>
          </div>
          <div className="bg-white border border-border rounded-[10px] px-3 py-2.5 text-center">
            <p className="text-3xl font-bold text-text-primary tracking-[-1px] leading-none">{notStarted}</p>
            <p className="text-xs text-text-muted mt-1">Not started</p>
          </div>
          <div className="bg-white border border-border rounded-[10px] px-3 py-2.5 text-center">
            <p className="text-3xl font-bold text-[#2563EB] tracking-[-1px] leading-none">{inProgress}</p>
            <p className="text-xs text-text-muted mt-1">In progress</p>
          </div>
          <div className="bg-white border border-border rounded-[10px] px-3 py-2.5 text-center">
            <p className="text-3xl font-bold text-[#16A34A] tracking-[-1px] leading-none">{submitted}</p>
            <p className="text-xs text-text-muted mt-1">Submitted</p>
          </div>
          <div className="bg-white border border-border rounded-[10px] px-3 py-2.5 text-center">
            <p className={`text-3xl font-bold tracking-[-1px] leading-none ${overdue > 0 ? "text-[#DC2626]" : "text-text-primary"}`}>{overdue}</p>
            <p className="text-xs text-text-muted mt-1">Overdue</p>
          </div>
        </div>

        <SiteInventoryCard assets={site.assets} remarks={site.remarks} onEdit={can.manageSites(vizUser) ? () => setEditing("equipment") : undefined} />

        {/* Workflow Coverage */}
        {Object.keys(workflowJobs).length > 0 && (
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-text-primary mb-3">Workflow Coverage</h2>
            {/* Phones: one card per workflow */}
            <div className="sm:hidden space-y-2">
              {coverageRows.map((r) => (
                <div key={r.id} className="bg-white border border-border rounded-[12px] px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-base font-medium text-text-primary min-w-0 break-words">{r.name}</p>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded shrink-0" style={{ color: r.sc.color, background: r.sc.bg }}>
                      <r.Icon size={9} /> {r.sc.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 mt-2.5 pt-2.5 border-t border-canvas">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-text-muted">Runs</p>
                      <p className="text-sm font-medium text-text-primary">{r.runs}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-text-muted">Submitted</p>
                      <p className="text-sm font-medium text-[#16A34A]">{r.submitted}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-text-muted">Last run</p>
                      <p className="text-sm text-text-secondary">{r.lastRun}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Tablet and up: table */}
            <div className="hidden sm:block bg-white border border-border rounded-[14px] overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="text-xs font-semibold text-text-muted uppercase tracking-[0.04em] px-4 py-2.5 text-left bg-canvas border-b border-border">Workflow</th>
                    <th className="text-xs font-semibold text-text-muted uppercase tracking-[0.04em] px-3 py-2.5 text-center bg-canvas border-b border-border">Runs</th>
                    <th className="text-xs font-semibold text-text-muted uppercase tracking-[0.04em] px-3 py-2.5 text-center bg-canvas border-b border-border">Submitted</th>
                    <th className="text-xs font-semibold text-text-muted uppercase tracking-[0.04em] px-3 py-2.5 text-left bg-canvas border-b border-border">Last Run</th>
                    <th className="text-xs font-semibold text-text-muted uppercase tracking-[0.04em] px-3 py-2.5 text-left bg-canvas border-b border-border">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {coverageRows.map((r) => (
                    <tr key={r.id} className="hover:bg-surface-hover transition-colors">
                      <td className="px-4 py-3 border-b border-canvas">
                        <p className="text-base font-medium text-text-primary">{r.name}</p>
                      </td>
                      <td className="px-3 py-3 border-b border-canvas text-center text-base text-text-primary">{r.runs}</td>
                      <td className="px-3 py-3 border-b border-canvas text-center text-base font-medium text-[#16A34A]">{r.submitted}</td>
                      <td className="px-3 py-3 border-b border-canvas text-base text-text-secondary">{r.lastRun}</td>
                      <td className="px-3 py-3 border-b border-canvas">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold px-1.5 py-0.5 rounded" style={{ color: r.sc.color, background: r.sc.bg }}>
                          <r.Icon size={9} /> {r.sc.label}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Job Timeline */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-text-primary">Job Timeline</h2>
            <span className="text-base text-text-muted">{jobs.length} job{jobs.length !== 1 ? "s" : ""}</span>
          </div>

          {jobsLoading ? (
            <div className="flex items-center justify-center py-12"><Loader2 size={16} className="animate-spin text-text-muted" /></div>
          ) : jobs.length === 0 ? (
            <div className="bg-white border border-border rounded-[14px] p-12 text-center">
              <Briefcase size={24} className="text-text-disabled mx-auto mb-3" />
              <p className="text-lg text-text-muted mb-1">No jobs for this site yet</p>
              <p className="text-base text-text-muted mb-4">Create a job to start tracking inspections.</p>
              {can.createJob(vizUser, myGroupRole) && (
                <Button size="sm" className="gap-1.5" onClick={() => navigate(`${basePath}/jobs/new?site_id=${site.id}`)}>
                  <Plus size={13} /> Create Job
                </Button>
              )}
            </div>
          ) : (
            <div>
              {months.map((monthKey) => {
                const { label, jobs: monthJobs } = jobsByMonth[monthKey];
                return (
                  <div key={monthKey}>
                    {/* Month header */}
                    <div className="flex items-center gap-3 mb-3 mt-2">
                      <span className="text-base font-semibold text-text-secondary">{label}</span>
                      <div className="flex-1 h-px bg-border" />
                      <span className="text-sm text-text-muted">{monthJobs.length} job{monthJobs.length !== 1 ? "s" : ""}</span>
                    </div>

                    {/* Timeline entries */}
                    {monthJobs.map((job) => (
                      <TimelineEntry
                        key={job.id}
                        job={job}
                        navigate={navigate}
                        projectId={projectId}
                        workflowName={workflowMap[job.workflow_id]}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <SiteFormModal
        open={!!editing}
        onClose={() => setEditing(false)}
        site={site}
        focus={editing}
        sites={allSites}
        opcos={project?.opcos || []}
        groups={circles}
      />
    </>
  );
}
