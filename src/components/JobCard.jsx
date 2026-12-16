import { Fragment } from "react";
import { UserCheck, UserRound, ChevronRight } from "lucide-react";
import { STATUS_CONFIG } from "@/lib/constants";

// Job titles are usually generated as "Site name (CODE) — Workflow name".
// Split that so the site is the heading and the workflow is the line under it.
const TITLE_PATTERN = /^(.+?)\s*(\([^)]+\))\s*[—–-]\s*(.+)$/;

function parseTitle(job, workflowName) {
  const m = job.title?.match(TITLE_PATTERN);
  if (m) return { heading: m[1], code: m[2], task: m[3] };
  return { heading: job.title, code: null, task: workflowName || job.site_name || null };
}

// Once work has been handed in, the assignee is the person who surveyed it.
const SURVEYED = new Set(["submitted", "reviewed"]);

export default function JobCard({ job, workflowName, onClick }) {
  const sc = STATUS_CONFIG[job.status] || STATUS_CONFIG.pending;
  const { heading, code, task } = parseTitle(job, workflowName);
  const person = job.assigned_to_name || job.assigned_to_email;
  const surveyed = SURVEYED.has(job.status);
  const PersonIcon = surveyed ? UserCheck : UserRound;
  const due = job.due_date ? new Date(job.due_date).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : null;

  return (
    <button
      onClick={onClick}
      className="group block w-full min-w-0 text-left bg-white border border-border rounded-[14px] px-5 pt-4 pb-3.5 cursor-pointer transition-[border-color,box-shadow] duration-200 hover:border-border-hover hover:shadow-[0_4px_14px_rgba(16,24,40,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      {/* Site + status */}
      <div className="flex items-start justify-between gap-4">
        <p className="text-[17px] font-semibold tracking-[-0.2px] text-text-primary min-w-0">
          {/* Wrap only at spaces, never at hyphens inside names like "Tower-2" or codes like "CH-002" */}
          {[...(heading || "").split(" "), ...(code ? [code] : [])].map((word, i) => (
            <Fragment key={i}>{i > 0 && " "}<span className="whitespace-nowrap">{word}</span></Fragment>
          ))}
        </p>
        <span className="text-[14px] font-medium shrink-0 leading-[26px]" style={{ color: sc.color }}>{sc.label}</span>
      </div>

      {/* Task */}
      {task && <p className="mt-1.5 text-[14px] text-text-primary break-words">{task}</p>}

      <div className="h-px bg-border my-3.5" />

      {/* Person + due */}
      <div className="flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <PersonIcon size={18} strokeWidth={1.75} className="text-text-muted shrink-0" />
            <div className="min-w-0">
              <p className="text-[13px] text-text-secondary">{surveyed ? "Surveyed by" : "Assigned to"}</p>
              <p className={`text-[15px] font-semibold truncate ${person ? "text-text-primary" : "text-text-muted"}`}>{person || "Unassigned"}</p>
            </div>
          </div>
          <p className="mt-2 text-[13px] text-text-secondary">{due ? `Due ${due}` : "No due date"}</p>
        </div>
        <ChevronRight size={18} className="text-text-muted shrink-0 group-hover:text-text-primary group-hover:translate-x-0.5 transition-all" />
      </div>
    </button>
  );
}
