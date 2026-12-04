import { RotateCcw } from "lucide-react";
import { STATUS_CONFIG } from "@/lib/constants";

function timeAgo(date) {
  const mins = Math.floor((Date.now() - new Date(date)) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// One labelled value: small label on top, value underneath.
function Field({ label, children, muted, danger, title }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-text-muted mb-0.5">{label}</p>
      <p
        title={title}
        className={`text-sm truncate ${danger ? "text-[#DC2626] font-semibold" : muted ? "text-text-muted" : "text-text-primary font-medium"}`}
      >
        {children}
      </p>
    </div>
  );
}

export default function JobCard({ job, circleName, workflowName, onClick }) {
  const sc = STATUS_CONFIG[job.status] || STATUS_CONFIG.pending;
  const isOverdue = job.status !== "reviewed" && job.due_date && new Date(job.due_date) < new Date();
  const dueStr = job.due_date ? new Date(job.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : null;
  const assignee = job.assigned_to_name || job.assigned_to_email;
  const updated = job.updated_at || job.created_at;

  return (
    <button
      onClick={onClick}
      className="group block w-full min-w-0 text-left bg-white border border-border rounded-[12px] px-4 py-3.5 cursor-pointer shadow-[0_1px_3px_rgba(0,0,0,0.04),0_1px_2px_rgba(0,0,0,0.02)] hover:border-border-hover hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)] transition-all duration-200"
    >
      {/* Title + status */}
      <div className="flex items-start gap-3 min-w-0">
        <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
          <p className="text-[15px] font-semibold tracking-[-0.15px] text-text-primary line-clamp-2 sm:line-clamp-1 break-words max-w-full group-hover:text-accent transition-colors">
            {job.title}
          </p>
          {job.rework_count > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full text-[#CA8A04] bg-[#FEFCE8] shrink-0">
              <RotateCcw size={10} /> Sent back {job.rework_count}×
            </span>
          )}
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full shrink-0" style={{ color: sc.color, background: sc.bg }}>
          {sc.label}
        </span>
      </div>

      {/* Details */}
      <div className="mt-3 pt-3 border-t border-canvas grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-x-4 gap-y-2.5">
        <Field label="Site" muted={!job.site_name}>{job.site_name || "None"}</Field>
        <Field label="Circle" muted={!circleName}>{circleName || "None"}</Field>
        <Field label="Workflow" muted={!workflowName}>{workflowName || "None"}</Field>
        <Field label="Assigned to" muted={!assignee}>{assignee || "Unassigned"}</Field>
        <Field label="Due" danger={isOverdue} muted={!dueStr}>
          {dueStr ? (isOverdue ? `${dueStr} · Overdue` : dueStr) : "No due date"}
        </Field>
        <Field label="Updated" title={new Date(updated).toLocaleString()}>{timeAgo(updated)}</Field>
      </div>
    </button>
  );
}
