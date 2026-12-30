import { useEffect, useState } from "react";
import { Check, MessageSquare, X } from "lucide-react";
import { answerResult, expectedText, shortLabel, shortShots, shotCount, shotPhotos } from "@/components/WorkflowBuilder/model";
import { displayAnswer, fieldAnswered, fieldPhotos, hasAnswer, isFlagged, isPhotoField, missingShots, needsProof, proofPhotos, taskStatus } from "./answers";
import { ProofThumb, ResultMark, ResultRing } from "./JobResults";

function PhotoTile({ photo, onOpen }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="min-w-0">
        <div className="aspect-[4/3] rounded-[10px] bg-canvas border border-border flex items-center justify-center px-2 text-center">
          <span className="text-[12px] text-text-muted">Photo unavailable</span>
        </div>
        <p className="text-[12px] text-text-secondary mt-1.5 truncate">{photo.label}</p>
      </div>
    );
  }
  return (
    <button onClick={() => onOpen(photo)} className="group text-left cursor-pointer min-w-0">
      <div className="aspect-[4/3] rounded-[10px] bg-canvas border border-border overflow-hidden">
        <img src={photo.url} alt={photo.label} loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300" />
      </div>
      <p className="text-[12px] text-text-secondary mt-1.5 truncate">{photo.label}</p>
    </button>
  );
}

function AnswerText({ field, val }) {
  const text = displayAnswer(field, val);
  if (text == null) {
    return field.required
      ? <span className="text-[#DC2626] font-medium">Not answered</span>
      : <span className="text-text-muted">Not answered</span>;
  }
  return <span className="text-text-primary font-medium break-words">{text}</span>;
}

const CHOICE_TYPES = ["boolean", "single_select", "multi_select"];

function StatusChip({ task, taskData, showStatus }) {
  const fields = task.fields || [];
  const answered = fields.filter((f) => fieldAnswered(f, taskData)).length;
  const st = taskStatus(task, taskData);
  const issues = st.fail + st.missing;
  if (!showStatus) return <span className="text-[13px] text-text-secondary shrink-0">{answered} of {fields.length} answered</span>;
  if (issues > 0) return <span className="px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[13px] font-semibold text-[#DC2626] shrink-0">{issues} issue{issues !== 1 ? "s" : ""}</span>;
  if (st.pass > 0) return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[13px] font-semibold text-[#15803D] shrink-0"><Check size={13} strokeWidth={3} /> OK</span>;
  return <span className="text-[13px] text-text-muted shrink-0">{answered > 0 ? "Recorded" : "No answers"}</span>;
}

const isNA = (val) => ["n/a", "na", "not applicable"].includes(String(val).trim().toLowerCase());

// Something that failed: the full question, so there is no doubt what the answer means.
function IssueBlock({ field, taskData, onOpenPhoto }) {
  const val = taskData?.[field.id];
  const has = hasAnswer(val);
  const proof = proofPhotos(field, taskData);
  return (
    <li className="flex items-stretch gap-3 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA]/70 pl-3 pr-2.5 py-2.5">
      <span className="mt-0.5"><ResultMark result="fail" /></span>
      <div className="flex-1 min-w-0">
        <p className="text-[14px] leading-snug text-text-primary break-words">{field.label}</p>
        <p className="mt-0.5 text-[14px]">
          <span className="font-bold text-[#DC2626]">
            {field.type === "photo_list" ? `Missing: ${missingShots(field, taskData).join(", ")}`
              : has ? displayAnswer(field, val) : field.type === "image" ? "No photo" : "Not answered"}
          </span>
          {has && expectedText(field) && <span className="text-[12.5px] text-text-secondary"> · {expectedText(field).toLowerCase()}</span>}
        </p>
      </div>
      {proof.length > 0 && (
        <div className="flex gap-1.5 self-center" onClick={(e) => e.stopPropagation()}>
          {proof.map((p, i) => <ProofThumb key={i} photo={p} onOpen={onOpenPhoto} />)}
        </div>
      )}
    </li>
  );
}

// A measured or recorded value as a small tile.
function ReadingTile({ field, val }) {
  const text = displayAnswer(field, val);
  const result = answerResult(field, val);
  const long = text.length > 26; // serial numbers, remarks
  return (
    <div className={`min-w-0 rounded-[10px] bg-canvas px-3 py-2 ${long || text.length > 14 ? "col-span-2" : ""}`}>
      <dt className="text-[12.5px] leading-snug text-text-secondary break-words">{shortLabel(field)}</dt>
      <dd className={`mt-0.5 flex items-center gap-1.5 text-text-primary break-words ${long ? "text-[14px] leading-relaxed" : "text-[17px] font-semibold tabular-nums"}`}>
        <span className={`min-w-0 ${long ? "line-clamp-4" : ""}`}>{text}</span>
        {result === "pass" && <Check size={15} strokeWidth={3} className="text-[#16A34A] shrink-0" aria-label="In range" />}
      </dd>
    </div>
  );
}

// A task as a card: what failed, what was measured, and a tick for every check that passed.
// Clicking the card opens every question and answer of the task.
export function TaskCard({ task, taskData, reworkComment, showStatus = false, onOpen, onOpenPhoto }) {
  const all = task.fields || [];
  const fields = all.filter((f) => !isPhotoField(f));
  const answered = all.filter((f) => fieldAnswered(f, taskData)).length;
  const st = taskStatus(task, taskData);
  const issueCount = st.fail + st.missing;
  const isCheck = (f) => CHOICE_TYPES.includes(f.type);
  const ok = (f) => !isFlagged(f, taskData) && hasAnswer(taskData?.[f.id]);
  const issues = showStatus ? all.filter((f) => isFlagged(f, taskData)) : [];
  const readings = showStatus ? fields.filter((f) => !isCheck(f) && ok(f)) : [];
  const okChecks = showStatus ? fields.filter((f) => isCheck(f) && ok(f)) : [];
  // Checks that do not apply to this site go last.
  const checks = [...okChecks.filter((f) => !isNA(taskData[f.id])), ...okChecks.filter((f) => isNA(taskData[f.id]))];
  const photos = showStatus ? all.flatMap((f) => fieldPhotos(f, taskData)) : [];
  return (
    <section
      id={`task-${task.id}`}
      onClick={onOpen}
      className="group break-inside-avoid mb-4 bg-white border border-border rounded-[14px] cursor-pointer hover:border-border-hover hover:shadow-[0_6px_20px_rgba(16,24,40,0.07)] transition-shadow"
    >
      <div className="flex items-center gap-3 px-5 pt-4 pb-3.5">
        <span className="w-8 h-8 rounded-[9px] bg-canvas flex items-center justify-center text-[16px] shrink-0">{task.icon || "📋"}</span>
        <div className="flex-1 min-w-0">
          <button onClick={(e) => { e.stopPropagation(); onOpen(); }} title="See every question and answer" className="block max-w-full text-left text-[16px] leading-tight font-semibold text-text-primary group-hover:text-accent break-words cursor-pointer">
            {task.name}
          </button>
          <p className="mt-1 text-[13px]">
            {!showStatus ? <span className="text-text-secondary">{answered} of {all.length} answered</span>
              : issueCount > 0 ? <><span className="font-semibold text-[#DC2626]">{issueCount} issue{issueCount !== 1 ? "s" : ""}</span><span className="text-text-secondary"> · {st.pass} passed</span></>
              : st.pass > 0 ? <span className="font-medium text-[#15803D]">All {st.pass} checks passed</span>
              : <span className="text-text-muted">{answered > 0 ? "Recorded" : "No answers"}</span>}
            {reworkComment && <span className="font-medium text-[#B45309]"> · Reviewer feedback</span>}
          </p>
        </div>
        {showStatus && (st.pass > 0 || issueCount > 0) && (
          <ResultRing pass={st.pass} fail={issueCount} size={34}>
            {issueCount > 0
              ? <span className="text-[12px] font-bold text-[#DC2626]">{issueCount}</span>
              : <Check size={14} strokeWidth={3.5} className="text-[#16A34A]" />}
          </ResultRing>
        )}
      </div>

      {(issues.length > 0 || readings.length > 0 || checks.length > 0 || photos.length > 0) && (
        <div className="px-5 pb-5 space-y-4">
          {issues.length > 0 && (
            <ul className="space-y-1.5">
              {issues.map((f) => <IssueBlock key={f.id} field={f} taskData={taskData} onOpenPhoto={onOpenPhoto} />)}
            </ul>
          )}
          {readings.length > 0 && (
            <dl className="grid grid-cols-2 gap-2">
              {readings.map((f) => <ReadingTile key={f.id} field={f} val={taskData[f.id]} />)}
            </dl>
          )}
          {checks.length > 0 && (
            <ul className="space-y-1.5">
              {checks.map((f) => {
                const val = taskData[f.id];
                const na = isNA(val);
                const passed = answerResult(f, val) === "pass" && !na;
                const plain = ["yes", "no", "true", "false"].includes(String(val).toLowerCase());
                return (
                  <li key={f.id} className="flex items-start gap-2 text-[14px] leading-snug text-text-primary">
                    {passed
                      ? <Check size={15} strokeWidth={3} className="text-[#16A34A] shrink-0 mt-[2px]" aria-label="Pass" />
                      : <span className="w-[15px] text-center text-text-muted shrink-0" aria-hidden="true">–</span>}
                    <span className={na ? "text-text-muted" : ""}>{shortLabel(f)}{(!passed || !plain) && <span className="text-text-muted"> ({displayAnswer(f, val)})</span>}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {photos.length > 0 && (
            <div className="flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
              {photos.map((p, i) => <ProofThumb key={i} photo={p} onOpen={onOpenPhoto} />)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// Every question of one task with its answer, in a panel over the page. Close with the X, Esc or a click outside.
export function TaskDialog({ task, taskData, reworkComment, showStatus, onClose, onOpenPhoto, paused }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !paused) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, paused]);
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);
  return (
    <div className="fixed inset-0 z-[90] flex items-start sm:items-center justify-center sm:p-6 animate-[fadeIn_0.15s_ease-out]">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={task.name} className="@container relative bg-white sm:rounded-[14px] shadow-[0_20px_48px_rgba(0,0,0,0.16)] w-full max-w-[1000px] h-full sm:h-auto sm:max-h-[88vh] flex flex-col">
        <div className="flex items-center gap-3 px-5 py-3.5 border-b border-border shrink-0">
          <h2 className="flex-1 min-w-0 text-[17px] font-semibold text-text-primary break-words">{task.name}</h2>
          <StatusChip task={task} taskData={taskData} showStatus={showStatus} />
          <button onClick={onClose} aria-label="Close" className="w-9 h-9 -mr-2 flex items-center justify-center rounded-lg text-text-secondary hover:bg-canvas cursor-pointer"><X size={18} /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">
          <TaskAnswers task={task} taskData={taskData} reworkComment={reworkComment} setPreview={onOpenPhoto} />
        </div>
      </div>
    </div>
  );
}

function TaskAnswers({ task, taskData, reworkComment, setPreview }) {
  const fields = task.fields || [];
  const imageFields = fields.filter(isPhotoField);
  const photos = imageFields.flatMap((f) => fieldPhotos(f, taskData));
  // A placeholder for every photo question without a photo, and for every photo of a list that is short
  const missingPhotoFields = imageFields.flatMap((f) => f.type === "photo_list"
    ? shortShots(f, taskData).map((s) => ({ id: `${f.id}/${s.id}`, required: f.required, label: s.label || f.label, note: `${shotPhotos(f, s, taskData).length} of ${shotCount(s)}` }))
    : hasAnswer(taskData?.[f.id]) ? [] : [f]);
  const answerFields = fields.filter((f) => !isPhotoField(f));
  return (
    <>
    {reworkComment && (
      <div className="flex items-start gap-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] px-3.5 py-3 mb-4">
        <MessageSquare size={14} className="text-[#B45309] shrink-0 mt-0.5" />
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[#B45309]">Reviewer feedback</p>
          <p className="text-[14px] text-text-primary mt-0.5 break-words">{reworkComment}</p>
        </div>
      </div>
    )}

    {fields.length === 0 && <p className="text-[14px] text-text-muted py-2">This task has no fields.</p>}

    {/* Photos */}
    {(photos.length > 0 || missingPhotoFields.length > 0) && (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mb-4">
        {photos.map((p, i) => <PhotoTile key={i} photo={p} onOpen={setPreview} />)}
        {missingPhotoFields.map((f) => (
          <div key={f.id} className="min-w-0">
            <div className="aspect-[4/3] rounded-[10px] border border-dashed border-border-hover flex items-center justify-center px-2 text-center">
              <span className={`text-[12px] ${f.required ? "text-[#DC2626] font-medium" : "text-text-muted"}`}>{f.note ? `${f.note} photos` : "No photo"}</span>
            </div>
            <p className="text-[12px] text-text-secondary mt-1.5 truncate">{f.label}</p>
          </div>
        ))}
      </div>
    )}

    {/* Answers: two columns on wide screens so a long task fits on one screen */}
    {answerFields.length > 0 && (
      <dl className="grid grid-cols-1 @3xl:grid-cols-2 gap-x-10 border-t border-border">
        {answerFields.map((field) => {
          const val = taskData?.[field.id];
          const result = answerResult(field, val);
          const text = displayAnswer(field, val);
          const long = text != null && text.length > 28;
          const photos = proofPhotos(field, taskData);
          return (
            <div key={field.id} className={`py-2.5 border-b border-border ${long ? "@3xl:col-span-2" : "flex items-start justify-between gap-4"}`}>
              <dt className="text-[14px] text-text-secondary break-words min-w-0">{field.label}</dt>
              <dd className={`text-[14px] ${long ? "mt-1" : "text-right shrink-0 max-w-[48%]"}`}>
                <span className={result === "fail" ? "[&>span:first-child]:!text-[#DC2626] [&>span:first-child]:!font-semibold" : ""}>
                  <AnswerText field={field} val={val} />
                </span>
                {result && <span className="ml-1.5"><ResultMark result={result} /></span>}
                {expectedText(field) && <p className="text-[12px] text-text-muted mt-0.5">{expectedText(field)}</p>}
                {/* Photo the agent took because of this answer */}
                {photos.length > 0 ? (
                  <div className={`flex flex-wrap gap-2 mt-2 ${long ? "" : "justify-end"}`}>
                    {photos.map((p, i) => <ProofThumb key={i} photo={p} onOpen={setPreview} />)}
                  </div>
                ) : needsProof(field, val) ? (
                  <p className="text-[12px] text-text-secondary mt-1">No photo was added</p>
                ) : null}
              </dd>
            </div>
          );
        })}
      </dl>
    )}
    </>
  );
}
