import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Images, X } from "lucide-react";
import { expectedText } from "@/components/WorkflowBuilder/model";
import { displayAnswer, hasAnswer, isFlagged, missingShots, proofPhotos, taskStatus } from "./answers";

// Full-screen photo viewer. Close it with the X, a tap outside the photo, Esc, the phone's back button or a swipe down.
// With a list of photos, the arrows, the arrow keys and a sideways swipe move between them.
export function ImageLightbox({ src, onClose, photos = [], onNavigate }) {
  const open = !!src;
  const index = src ? photos.findIndex((p) => p.url === src.url) : -1;
  const canMove = !!onNavigate && index >= 0 && photos.length > 1;
  const [drag, setDrag] = useState(null); // { x0, y0, dx, dy } while a finger is on the photo
  const closedByBack = useRef(false);
  const gesture = useRef(null);
  const live = useRef({});
  useEffect(() => {
    live.current = { onClose, move: (step) => canMove && onNavigate(photos[(index + step + photos.length) % photos.length]) };
  });

  // The back button closes the photo and stays on the page.
  useEffect(() => {
    if (!open) return;
    closedByBack.current = false;
    window.history.pushState({ ...window.history.state, photoViewer: true }, "");
    const onPop = () => { closedByBack.current = true; live.current.onClose(); };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!closedByBack.current && window.history.state?.photoViewer) window.history.back();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") live.current.onClose();
      else if (e.key === "ArrowRight") live.current.move(1);
      else if (e.key === "ArrowLeft") live.current.move(-1);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [open]);

  if (!src) return null;

  const move = (step) => live.current.move(step);
  // The gesture is tracked in a ref so the end of a quick swipe always sees where the finger went.
  const touch = {
    onTouchStart: (e) => { const t = e.touches[0]; gesture.current = { x0: t.clientX, y0: t.clientY, dx: 0, dy: 0 }; setDrag(gesture.current); },
    onTouchMove: (e) => {
      if (!gesture.current) return;
      const t = e.touches[0];
      gesture.current = { ...gesture.current, dx: t.clientX - gesture.current.x0, dy: t.clientY - gesture.current.y0 };
      setDrag(gesture.current);
    },
    onTouchEnd: () => {
      const g = gesture.current;
      gesture.current = null;
      setDrag(null);
      if (!g) return;
      if (g.dy > 90 && g.dy > Math.abs(g.dx)) onClose();
      else if (Math.abs(g.dx) > 60 && Math.abs(g.dx) > Math.abs(g.dy)) move(g.dx < 0 ? 1 : -1);
    },
  };
  const pull = drag && drag.dy > 0 && drag.dy > Math.abs(drag.dx) ? drag.dy : 0;
  const arrow = "absolute top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 flex items-center justify-center cursor-pointer hover:bg-white/20 transition-colors z-10 text-white";

  return (
    <div role="dialog" aria-modal="true" aria-label={src.label || "Photo"} className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-[fadeIn_0.15s_ease-out]" style={{ background: `rgba(0,0,0,${Math.max(0.35, 0.85 - pull / 500)})` }} onClick={onClose}>
      <button onClick={onClose} aria-label="Close photo" className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 flex items-center justify-center cursor-pointer hover:bg-white/20 transition-colors z-10">
        <X size={20} className="text-white" />
      </button>
      {canMove && (
        <>
          <button onClick={(e) => { e.stopPropagation(); move(-1); }} aria-label="Previous photo" className={`${arrow} left-3 sm:left-5`}><ChevronLeft size={22} /></button>
          <button onClick={(e) => { e.stopPropagation(); move(1); }} aria-label="Next photo" className={`${arrow} right-3 sm:right-5`}><ChevronRight size={22} /></button>
        </>
      )}
      <img
        key={src.url}
        src={src.url}
        alt={src.label}
        draggable={false}
        {...touch}
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-[82vh] rounded-xl object-contain shadow-2xl touch-none select-none"
        style={{ transform: pull ? `translateY(${pull}px) scale(${Math.max(0.85, 1 - pull / 1200)})` : undefined, transition: drag ? "none" : "transform 0.2s" }}
      />
      <p className="absolute bottom-5 left-4 right-4 text-center text-white/80 text-sm pointer-events-none">
        {src.label}{canMove ? `${src.label ? " · " : ""}${index + 1} of ${photos.length}` : ""}
      </p>
    </div>
  );
}

export function ProofThumb({ photo, onOpen }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="w-[72px] h-[54px] rounded-lg bg-canvas border border-border flex items-center justify-center text-[11px] text-text-muted text-center leading-tight">Photo unavailable</span>;
  return (
    <button onClick={() => onOpen(photo)} aria-label={`Open photo: ${photo.label}`} className="w-[72px] h-[54px] shrink-0 rounded-lg bg-canvas border border-border overflow-hidden cursor-pointer hover:border-border-hover">
      <img src={photo.url} alt={photo.label} loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover" />
    </button>
  );
}

// A small mark after the answer: green tick for a pass, red for one that needs attention.
export function ResultMark({ result }) {
  if (result === "pass") return <span title="Pass" className="inline-flex w-[18px] h-[18px] rounded-full bg-[#ECFDF5] text-[#15803D] items-center justify-center shrink-0 align-[-3px]"><Check size={11} strokeWidth={3} /><span className="sr-only">Pass</span></span>;
  if (result === "fail") return <span title="Needs attention" className="inline-flex w-[18px] h-[18px] rounded-full bg-[#FEF2F2] text-[#DC2626] items-center justify-center shrink-0 align-[-3px]"><X size={11} strokeWidth={3} /><span className="sr-only">Needs attention</span></span>;
  return null;
}


// A small ring: how much of the task passed (green) and how much needs attention (red).
export function ResultRing({ pass = 0, fail = 0, size = 30, stroke = 4, children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = pass + fail;
  const passLen = total ? (pass / total) * c : 0;
  const arc = (color, len, offset) => (
    <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} />
  );
  return (
    <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} className="-rotate-90">
        {arc("#E6E8EC", c, 0)}
        {total > 0 && arc("#22A55B", passLen, 0)}
        {fail > 0 && arc("#DC2626", c - passLen, passLen)}
      </svg>
      {children && <span className="absolute inset-0 flex items-center justify-center">{children}</span>}
    </span>
  );
}

// The job in one line: the result, the counts behind it, and a way into the photos.
export function SummaryRibbon({ tasks, submissions, totals, photos, onOpenPhoto }) {
  const issues = tasks.reduce((n, t) => n + (t.fields || []).filter((f) => isFlagged(f, submissions[t.id])).length, 0);
  const judged = totals.pass + totals.fail;
  const okTasks = tasks.filter((t) => { const st = taskStatus(t, submissions[t.id]); return st.fail + st.missing === 0; }).length;
  const stat = (value, label, color = "text-text-primary") => (
    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
      <dd className={`text-[19px] font-bold tabular-nums ${color}`}>{value}</dd>
      <dt className="text-[13.5px] text-text-secondary">{label}</dt>
    </div>
  );
  return (
    <section aria-label="Job summary" className="mt-3 bg-white border border-border rounded-[14px] px-5 py-3 flex flex-wrap items-center gap-x-8 gap-y-2.5">
      <div className="flex items-center gap-3">
        <ResultRing pass={totals.pass} fail={issues} size={46} stroke={6} />
        <p className="flex items-baseline gap-1.5 whitespace-nowrap">
          <span className="text-[24px] leading-none font-bold tracking-[-0.5px] text-text-primary tabular-nums">{judged ? `${Math.round((totals.pass / judged) * 100)}%` : "–"}</span>
          <span className="text-[13.5px] text-text-secondary">passed</span>
        </p>
      </div>
      <dl className="flex flex-wrap items-baseline gap-x-8 gap-y-1">
        {stat(totals.pass, "checks passed", "text-[#15803D]")}
        {stat(issues, issues === 1 ? "needs attention" : "need attention", issues ? "text-[#DC2626]" : "text-text-primary")}
        {stat(`${okTasks} of ${tasks.length}`, "tasks OK")}
      </dl>
      {photos.length > 0 && (
        <button onClick={() => onOpenPhoto(photos[0])} className="ml-auto inline-flex items-center gap-2 h-9 px-3.5 rounded-full border border-border text-[13.5px] font-semibold text-text-primary hover:border-border-hover hover:bg-canvas cursor-pointer whitespace-nowrap">
          <Images size={15} className="text-text-secondary" /> {photos.length} photo{photos.length !== 1 ? "s" : ""} <ChevronRight size={14} className="text-text-muted -mr-1" />
        </button>
      )}
    </section>
  );
}

// Everything that failed, grouped under the task it belongs to. Groups wrap into columns, so a long list stays readable.
export function FailuresCard({ tasks, submissions, onOpenTask, onOpenPhoto }) {
  const issues = tasks.flatMap((task) => (task.fields || []).filter((f) => isFlagged(f, submissions[task.id])).map((field) => ({ task, field })));
  if (issues.length === 0) {
    return (
      <section aria-label="Needs attention" className="mt-3 flex items-center gap-2.5 bg-white border border-border rounded-[14px] px-5 py-3.5">
        <span className="w-6 h-6 rounded-full bg-[#ECFDF5] text-[#15803D] flex items-center justify-center shrink-0"><Check size={14} strokeWidth={3} /></span>
        <p className="text-[14.5px] text-text-primary">Nothing needs attention. Every checked answer passed.</p>
      </section>
    );
  }
  const groups = tasks.map((task) => ({ task, fields: (task.fields || []).filter((f) => isFlagged(f, submissions[task.id])) })).filter((g) => g.fields.length > 0);
  return (
    <section aria-label="Needs attention" className="@container mt-3 bg-white border border-border rounded-[14px] px-5 pt-3.5 pb-4">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-text-primary">
        Needs attention <span className="px-2 py-px rounded-full bg-[#FEF2F2] text-[#DC2626] text-[13px] font-bold tabular-nums">{issues.length}</span>
        <span className="text-[13px] font-normal text-text-secondary">in {groups.length} task{groups.length !== 1 ? "s" : ""}</span>
      </h2>
      <div className="mt-3 grid grid-cols-1 @2xl:grid-cols-2 @5xl:grid-cols-3 gap-x-8 gap-y-4">
        {groups.map(({ task, fields }) => {
          const data = submissions[task.id];
          return (
            <div key={task.id} className="min-w-0 self-start border-l-[3px] border-[#DC2626] pl-3.5">
              <button onClick={() => onOpenTask(task.id)} title="See every answer in this task" className="group inline-flex items-center gap-1 max-w-full text-left cursor-pointer">
                <span className="text-[14.5px] font-semibold text-text-primary group-hover:text-accent break-words">{task.name}</span>
                <ChevronRight size={14} className="shrink-0 text-text-muted group-hover:text-accent" />
              </button>
              <ul className="mt-1 space-y-1.5">
                {fields.map((field) => {
                  const val = data?.[field.id];
                  const has = hasAnswer(val);
                  return (
                    <li key={field.id} className="flex items-center gap-3">
                      <p className="flex-1 min-w-0 text-[14px] leading-snug text-text-secondary break-words">
                        {field.label}{" "}
                        <span className="font-bold text-[#DC2626]">{field.type === "photo_list" ? `Missing: ${missingShots(field, data).join(", ")}` : has ? displayAnswer(field, val) : field.type === "image" ? "No photo" : "Not answered"}</span>
                        {has && expectedText(field) && <span className="text-[13px]"> ({expectedText(field).toLowerCase()})</span>}
                      </p>
                      {proofPhotos(field, data).map((p, n) => <ProofThumb key={n} photo={p} onOpen={onOpenPhoto} />)}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

