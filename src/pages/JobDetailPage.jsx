import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, CheckCircle2, MapPin, Send, RotateCcw, UserCheck, MessageSquare, Trash2 } from "lucide-react";
import { useJob, useGroup, useReviewJob, useReworkJob, useReassignJob, useResendJob } from "@/lib/queries";
import ProjectShell from "@/components/ProjectShell";
import { useUser } from "@/auth/UserProvider";
import { can, getMyGroupRole } from "@/lib/permissions";
import { STATUS_CONFIG } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { TaskCard, TaskDialog } from "@/components/JobActions/TaskSection";
import { FailuresCard, ImageLightbox, SummaryRibbon } from "@/components/JobActions/JobResults";
import { fieldPhotos, proofPhotos, taskStatus } from "@/components/JobActions/answers";
import ReworkModal from "@/components/JobActions/ReworkModal";
import ReassignModal from "@/components/JobActions/ReassignModal";
import DeleteJobsDialog from "@/components/JobActions/DeleteJobsDialog";

// Job titles are usually generated as "Site name (CODE) — Workflow name".
const TITLE_PATTERN = /^(.+?)\s*(\([^)]+\))\s*[—–-]\s*(.+)$/;

function formatDate(d, withTime = false) {
  return new Date(d).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

// One fact in the header: small label over its value.
function Meta({ label, value, note }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-text-secondary">{label}</dt>
      <dd className="text-[14px] font-semibold text-text-primary break-words">
        {value}{note && <span className="ml-1.5 text-[12px] font-semibold text-[#DC2626]">{note}</span>}
      </dd>
    </div>
  );
}

export default function JobDetailPage() {
  const { vizUser } = useUser();
  const navigate = useNavigate();
  const { id: projectId, jobId } = useParams();
  const basePath = projectId ? `/projects/${projectId}` : "";

  const { data: job, isLoading: jobLoading, error: jobError } = useJob(jobId);
  const { data: project } = useGroup(projectId);
  const myGroupRole = getMyGroupRole(project, vizUser);

  const reviewMutation = useReviewJob(jobId);
  const reworkMutation = useReworkJob(jobId);
  const reassignMutation = useReassignJob(jobId);
  const resendMutation = useResendJob(jobId);

  const [showReviewConfirm, setShowReviewConfirm] = useState(false);
  const [showReworkModal, setShowReworkModal] = useState(false);
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [showResendConfirm, setShowResendConfirm] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [actionSuccess, setActionSuccess] = useState(null);
  const [openTaskId, setOpenTaskId] = useState(null); // the task whose questions and answers are open
  const [photo, setPhoto] = useState(null); // the photo open in the viewer

  function showSuccess(msg) {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(null), 3000);
  }

  const actionLoading = reviewMutation.isPending || reworkMutation.isPending || reassignMutation.isPending || resendMutation.isPending;

  function handleReview() {
    reviewMutation.mutate(undefined, {
      onSuccess: () => { setShowReviewConfirm(false); showSuccess("Job marked as reviewed"); },
    });
  }

  function handleRework(comments) {
    reworkMutation.mutate(comments, {
      onSuccess: () => { setShowReworkModal(false); showSuccess("Job sent back for rework"); },
    });
  }

  function handleReassign(userId) {
    reassignMutation.mutate(userId, {
      onSuccess: () => { setShowReassignModal(false); showSuccess("Job reassigned"); },
    });
  }

  function handleResend() {
    resendMutation.mutate(undefined, {
      onSuccess: () => { setShowResendConfirm(false); showSuccess("Reminder sent to agent"); },
    });
  }

  const loading = jobLoading;
  const error = jobError?.message;

  if (loading) {
    return (
      <ProjectShell>
        <div className="flex items-center justify-center py-32">
          <Loader2 size={16} className="animate-spin text-text-muted" />
        </div>
      </ProjectShell>
    );
  }

  if (error || !job) {
    return (
      <ProjectShell>
        <div className="max-w-[600px] mx-auto text-center px-6 py-20">
          <p className="text-lg text-[#DC2626] mb-4">{error || "Job not found"}</p>
          <Button variant="secondary" onClick={() => navigate(`${basePath}/jobs`)}>Back to Jobs</Button>
        </div>
      </ProjectShell>
    );
  }

  const sc = STATUS_CONFIG[job.status] || STATUS_CONFIG.pending;
  const tasks = job.capture_config?.tasks || [];
  const submissions = job.submissions || {};
  const reworkComments = job.rework_comments || {};

  const isPending = job.status === "pending";
  const isSubmitted = job.status === "submitted";
  const surveyed = isSubmitted || job.status === "reviewed";

  const statusById = Object.fromEntries(tasks.map((t) => [t.id, taskStatus(t, submissions[t.id])]));
  const totals = tasks.reduce((sum, t) => {
    const st = statusById[t.id];
    return { pass: sum.pass + st.pass, fail: sum.fail + st.fail, missing: sum.missing + st.missing, photos: sum.photos + st.photos };
  }, { pass: 0, fail: 0, missing: 0, photos: 0 });

  // Every photo of the job, in page order, so the viewer can step through them.
  const allPhotos = tasks.flatMap((t) => (t.fields || []).flatMap((f) => [...fieldPhotos(f, submissions[t.id]), ...proofPhotos(f, submissions[t.id])]));

  const person = job.assigned_to_name || job.assigned_to_email;
  const canAct = can.manageJobs(vizUser, myGroupRole) && (isPending || isSubmitted);

  const m = job.title?.match(TITLE_PATTERN);
  const heading = m ? m[1] : job.title;
  const code = m ? m[2] : null;
  const taskName = m ? m[3] : null;
  const siteLabel = m ? [heading, code].filter(Boolean).join(" ") : job.site_name;

  // Reviewer feedback, by task. Feedback can point at a task the workflow no longer has, so list it all here.
  const taskNameById = Object.fromEntries(tasks.map((t) => [t.id, t.name]));
  const feedback = Object.entries(reworkComments).filter(([, c]) => c);

  const isOverdue = job.due_date && !surveyed && new Date(job.due_date) < new Date();
  const updated = job.updated_at || job.created_at;

  const report = surveyed && tasks.length > 0; // a finished inspection shows its result


  const openTask = tasks.find((t) => t.id === openTaskId);

  const responses = tasks.length === 0 ? (
    <div className="bg-white border border-border rounded-[14px] px-6 py-10 text-center">
      <p className="text-[15px] text-text-secondary">This job's workflow has no tasks.</p>
    </div>
  ) : (
    /* Cards flow down each column, so cards of different heights pack with no gaps */
    <div className={`columns-1 md:columns-2 gap-4 ${report ? "xl:columns-3" : ""}`}>
      {tasks.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          taskData={submissions[task.id]}
          reworkComment={reworkComments[task.id]}
          showStatus={surveyed}
          onOpen={() => setOpenTaskId(task.id)}
          onOpenPhoto={setPhoto}
        />
      ))}
    </div>
  );

  return (
    <ProjectShell>
      <div className={`${report ? "max-w-[1560px]" : "max-w-[880px]"} mx-auto px-4 sm:px-6 lg:px-8 py-5`}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <button
            onClick={() => navigate(`${basePath}/jobs`)}
            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
          >
            <ArrowLeft size={15} /> Jobs
          </button>
          {can.deleteJobs(vizUser) && (
            <button
              onClick={() => setShowDelete(true)}
              className="inline-flex items-center gap-1.5 text-[14px] font-medium text-text-muted hover:text-[#DC2626] transition-colors cursor-pointer"
            >
              <Trash2 size={14} /> Delete job
            </button>
          )}
        </div>

        {actionSuccess && (
          <div role="status" className="mb-4 flex items-center gap-2 bg-[#ECFDF5] border border-[#16A34A]/20 text-[#15803D] rounded-[10px] px-4 py-2.5 text-[14px] font-medium animate-[fadeIn_0.15s_ease-out]">
            <CheckCircle2 size={15} /> {actionSuccess}
          </div>
        )}

        {/* Header: who, when, and what to do with it, in one band */}
        <section className="bg-white border border-border rounded-[14px] px-5 sm:px-6 py-4 flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="min-w-0 flex-1 basis-[260px]">
            {/* The job, named after its workflow, then the site it was done at */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 className="text-[22px] font-semibold tracking-[-0.3px] text-text-primary leading-tight break-words">{taskName || job.title}</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[13px] font-semibold" style={{ color: sc.color, background: sc.bg }}>{sc.label}</span>
            </div>
            {siteLabel && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[20px] leading-tight font-semibold text-text-primary">
                <MapPin size={18} className="shrink-0 text-text-secondary" />
                {job.site_id && projectId
                  ? <Link to={`${basePath}/sites/${job.site_id}`} title="Open this site" className="hover:text-accent hover:underline">{siteLabel}</Link>
                  : <span>{siteLabel}</span>}
              </p>
            )}
            {job.rework_count > 0 && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#B45309]">
                <RotateCcw size={13} /> Sent back for rework {job.rework_count} time{job.rework_count !== 1 ? "s" : ""}
              </p>
            )}
          </div>

          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            <Meta label={surveyed ? "Surveyed by" : "Assigned to"} value={person || "Unassigned"} />
            <Meta label="Due" value={job.due_date ? formatDate(job.due_date) : "No due date"} note={isOverdue ? "Overdue" : null} />
            <Meta label="Last updated" value={formatDate(updated, true)} />
          </dl>

          {canAct && (
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 w-full sm:w-auto sm:ml-auto">
              {isSubmitted && (
                <>
                  <Button variant="secondary" onClick={() => setShowReworkModal(true)} className="gap-1.5 justify-center">
                    <RotateCcw size={14} /> Send back for rework
                  </Button>
                  <Button onClick={() => setShowReviewConfirm(true)} className="gap-1.5 justify-center">
                    <CheckCircle2 size={14} /> Mark as reviewed
                  </Button>
                </>
              )}
              {isPending && (
                <>
                  <Button variant="secondary" onClick={() => setShowResendConfirm(true)} className="gap-1.5 justify-center">
                    <Send size={14} /> Send reminder
                  </Button>
                  <Button variant="secondary" onClick={() => setShowReassignModal(true)} className="gap-1.5 justify-center">
                    <UserCheck size={14} /> Reassign
                  </Button>
                </>
              )}
            </div>
          )}
        </section>

        {/* Reviewer feedback */}
        {feedback.length > 0 && (
          <section className="mt-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-[14px] px-5 sm:px-6 py-4">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#B45309]">
              <MessageSquare size={14} /> Reviewer feedback
            </p>
            <ul className="mt-2 space-y-2">
              {feedback.map(([taskId, comment]) => (
                <li key={taskId} className="text-[15px] text-text-primary break-words">
                  {taskNameById[taskId] && <span className="font-semibold">{taskNameById[taskId]}: </span>}
                  {comment}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Instructions */}
        {job.instructions && (
          <section className="mt-3 bg-white border border-border rounded-[14px] px-5 sm:px-6 py-4">
            <p className="text-[13px] text-text-secondary">Instructions</p>
            <p className="mt-1 text-[15px] text-text-primary leading-relaxed whitespace-pre-wrap">{job.instructions}</p>
          </section>
        )}

        {report && (
          <>
            <SummaryRibbon tasks={tasks} submissions={submissions} totals={totals} photos={allPhotos} onOpenPhoto={setPhoto} />
            <FailuresCard tasks={tasks} submissions={submissions} onOpenTask={setOpenTaskId} onOpenPhoto={setPhoto} />
          </>
        )}

        <div className="mt-4">{responses}</div>
      </div>

      {openTask && (
        <TaskDialog
          task={openTask}
          taskData={submissions[openTask.id]}
          reworkComment={reworkComments[openTask.id]}
          showStatus={surveyed}
          onClose={() => setOpenTaskId(null)}
          onOpenPhoto={setPhoto}
          paused={!!photo}
        />
      )}

      <ImageLightbox src={photo} onClose={() => setPhoto(null)} photos={allPhotos} onNavigate={setPhoto} />

      {/* Modals */}
      <ConfirmDialog
        open={showReviewConfirm}
        onClose={() => setShowReviewConfirm(false)}
        onConfirm={handleReview}
        title="Mark as Reviewed"
        description="This will mark the job as reviewed. The field agent will be notified that their submission has been approved."
        confirmLabel="Confirm Review"
        loading={actionLoading}
      />

      <ConfirmDialog
        open={showResendConfirm}
        onClose={() => setShowResendConfirm(false)}
        onConfirm={handleResend}
        title="Resend Reminder"
        description="This will send a push notification to the assigned field agent reminding them about this pending job."
        confirmLabel="Send Reminder"
        loading={actionLoading}
      />

      <DeleteJobsDialog
        open={showDelete}
        jobs={[job]}
        onClose={() => setShowDelete(false)}
        onDeleted={() => navigate(`${basePath}/jobs`, { replace: true })}
      />

      <ReworkModal
        open={showReworkModal}
        onClose={() => setShowReworkModal(false)}
        tasks={tasks}
        onSubmit={handleRework}
        loading={actionLoading}
      />

      <ReassignModal
        open={showReassignModal}
        onClose={() => setShowReassignModal(false)}
        onSubmit={handleReassign}
        loading={actionLoading}
        currentAssignee={job.assigned_to}
      />
    </ProjectShell>
  );
}
