import { useEffect, useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, Check, RotateCcw } from "lucide-react";
import { AUTO_FIELDS, LAYOUTS, isAsked, photoTriggered, shotCount } from "./model";

// A close-enough mock of the field app, so admins can see (and try) what agents will get.

function PhotoSlot({ prompt, emphasis }) {
  return (
    <div className={`h-[74px] rounded-xl border-[1.5px] border-dashed flex flex-col items-center justify-center gap-1 ${emphasis ? "border-accent/50 bg-accent-light/50" : "border-border bg-canvas/60"}`}>
      <Camera size={17} className={emphasis ? "text-accent" : "text-text-muted"} />
      <span className={`text-sm font-medium ${emphasis ? "text-accent" : "text-text-muted"}`}>{prompt || "Take photo"}</span>
    </div>
  );
}

function Answer({ field, value, onChange }) {
  const base = "w-full rounded-xl border-[1.5px] border-border bg-white px-3 text-md text-text-primary placeholder:text-text-disabled focus:outline-none focus:border-accent";
  switch (field.type) {
    case "image":
      return <PhotoSlot />;
    case "photo_list":
      return (
        <div className="space-y-2">
          {(field.shots || []).map((s, i) => (
            <div key={s.id}>
              <p className="flex items-baseline gap-2 text-sm font-semibold text-text-primary mb-1">
                <span className="flex-1 min-w-0">{i + 1}. {s.label || <span className="italic text-text-muted font-normal">Unnamed photo</span>}</span>
                <span className="text-text-muted font-medium shrink-0">0 of {shotCount(s)}</span>
              </p>
              <PhotoSlot />
            </div>
          ))}
        </div>
      );
    case "boolean":
      return (
        <div className="grid grid-cols-2 gap-1.5">
          {[true, false].map((v) => {
            const on = !!value === v;
            return (
              <button key={String(v)} type="button" onClick={() => onChange(v)}
                className={`h-9 rounded-xl border-[1.5px] text-md font-semibold cursor-pointer transition-colors ${on ? "border-accent bg-accent-light text-accent" : "border-border bg-white text-text-secondary"}`}>
                {v ? "Yes" : "No"}
              </button>
            );
          })}
        </div>
      );
    case "single_select":
    case "multi_select": {
      const multi = field.type === "multi_select";
      const sel = multi ? (Array.isArray(value) ? value : []) : value;
      const opts = (field.options || []).filter((o) => o.trim());
      if (!opts.length) return <p className="text-sm text-text-muted italic">No options yet</p>;
      return (
        <div className="space-y-1.5">
          {opts.map((o) => {
            const on = multi ? sel.includes(o) : sel === o;
            return (
              <button key={o} type="button"
                onClick={() => onChange(multi ? (on ? sel.filter((x) => x !== o) : [...sel, o]) : on ? null : o)}
                className={`w-full flex items-center gap-2 text-left px-3 py-2 rounded-xl border-[1.5px] text-md cursor-pointer transition-colors ${on ? "border-accent bg-accent-light text-accent font-semibold" : "border-border bg-white text-text-primary"}`}>
                {multi && (
                  <span className={`w-3.5 h-3.5 rounded-[4px] border-[1.5px] flex items-center justify-center shrink-0 ${on ? "bg-accent border-accent" : "border-border-hover"}`}>
                    {on && <Check size={9} className="text-white" />}
                  </span>
                )}
                <span className="truncate">{o}</span>
              </button>
            );
          })}
        </div>
      );
    }
    case "text":
      return <textarea rows={2} value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder="Type here…" className={`${base} py-2 resize-none`} />;
    case "number":
      return <input type="number" value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder="0" className={`${base} h-9`} />;
    case "date":
      return <input type="date" value={value || ""} onChange={(e) => onChange(e.target.value)} className={`${base} h-9`} />;
    case "barcode":
      return <input value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder="Scan or enter code…" className={`${base} h-9 font-mono`} />;
    default:
      return null;
  }
}

function Question({ field, value, onChange, selected, onSelect }) {
  const needsPhoto = photoTriggered(field, value);
  return (
    <div
      data-preview-field={field.id}
      onClickCapture={onSelect}
      className={`rounded-xl -mx-1.5 px-1.5 py-1.5 transition-shadow ${selected ? "ring-2 ring-accent/40 bg-accent-light/20" : ""}`}
    >
      <p className="text-md font-semibold text-text-secondary mb-1.5 leading-snug">
        {field.label || <span className="italic text-text-muted font-normal">Untitled question</span>}
        {field.required && <span className="text-[#DC2626] ml-0.5">*</span>}
      </p>
      <Answer field={field} value={value} onChange={onChange} />
      {needsPhoto && (
        <div className="mt-2 animate-[fadeIn_0.2s_ease-out]">
          <p className="text-sm font-semibold text-accent mb-1">Photo required <span className="text-[#DC2626]">*</span></p>
          <PhotoSlot prompt={field.photo_rule.label} emphasis />
        </div>
      )}
    </div>
  );
}

function TaskBody({ task, answers, setAnswer, selectedFieldId, onSelectField }) {
  return (
    <div className="space-y-3">
      {task.description && <p className="text-sm text-text-muted leading-relaxed">{task.description}</p>}
      {task.fields.length === 0 && <p className="text-sm text-text-muted italic py-6 text-center">No questions in this task yet</p>}
      {task.fields.filter((f) => isAsked(task, f, answers)).map((f) => (
        <Question
          key={f.id}
          field={f}
          value={answers[f.id]}
          onChange={(v) => setAnswer(f.id, v)}
          selected={f.id === selectedFieldId}
          onSelect={() => onSelectField(task.id, f.id)}
        />
      ))}
    </div>
  );
}

export default function PhonePreview({ workflowName, tasks, layout, onLayoutChange, selectedTaskId, selectedFieldId, onSelectTask, onSelectField }) {
  const [answers, setAnswers] = useState({});
  const screenRef = useRef(null);
  const setAnswer = (id, v) => setAnswers((a) => ({ ...a, [id]: v }));
  const idx = Math.max(0, tasks.findIndex((t) => t.id === selectedTaskId));
  const task = tasks[idx];
  const multi = layout === "multi_page";

  // Keep the selected question (or task) in view inside the phone.
  useEffect(() => {
    const root = screenRef.current;
    if (!root) return;
    const el = (selectedFieldId && root.querySelector(`[data-preview-field="${selectedFieldId}"]`)) || root.querySelector(`[data-preview-task="${selectedTaskId}"]`);
    if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    else if (multi) root.scrollTop = 0;
  }, [selectedTaskId, selectedFieldId, multi]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.8px] text-text-muted">Preview</p>
          <p className="text-base text-text-muted">What the field agent sees. Try answering.</p>
        </div>
        {Object.keys(answers).length > 0 && (
          <button onClick={() => setAnswers({})} className="flex items-center gap-1 text-base font-medium text-text-muted hover:text-text-primary cursor-pointer" title="Clear preview answers">
            <RotateCcw size={12} /> Reset
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-5">
        {/* Layout */}
        <div className="mb-4">
          <p className="text-base font-semibold text-text-secondary mb-1.5">Layout</p>
          <div role="radiogroup" aria-label="Layout" className="grid grid-cols-2 p-0.5 rounded-lg bg-canvas border border-border">
            {LAYOUTS.map((l) => (
              <button key={l.value} role="radio" aria-checked={layout === l.value} onClick={() => onLayoutChange(l.value)}
                className={`h-8 rounded-md text-base font-semibold transition-all cursor-pointer ${layout === l.value ? "bg-white text-text-primary shadow-[0_1px_3px_rgba(0,0,0,0.08)]" : "text-text-secondary hover:text-text-primary"}`}>
                {l.label}
              </button>
            ))}
          </div>
        </div>

        {/* Phone */}
        <div className="mx-auto w-[300px] rounded-[34px] bg-[#1A1D23] p-[9px] shadow-[0_20px_48px_rgba(0,0,0,0.12),0_4px_12px_rgba(0,0,0,0.06)]">
          <div className="rounded-[26px] bg-canvas overflow-hidden h-[560px] flex flex-col">
            <div className="bg-accent text-white px-4 pt-3 pb-3 shrink-0">
              <div className="flex justify-between text-2xs font-semibold opacity-80 mb-2"><span>9:41</span><span>●●● ▮</span></div>
              <p className="text-sm opacity-80">Site · Job</p>
              <p className="text-lg font-semibold truncate">{workflowName || "Workflow"}</p>
            </div>

            {tasks.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-sm text-text-muted px-6 text-center">Add a task to see it here</div>
            ) : multi ? (
              <>
                <div className="flex items-center justify-between px-4 py-2.5 bg-white border-b border-border shrink-0">
                  <span className="text-sm font-semibold text-text-secondary">Task {idx + 1} of {tasks.length}</span>
                  <div className="flex gap-1">
                    {tasks.map((t, i) => (
                      <button key={t.id} onClick={() => onSelectTask(t.id)} aria-label={`Go to task ${i + 1}`}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${i === idx ? "w-4 bg-accent" : "w-1.5 bg-border-hover"}`} />
                    ))}
                  </div>
                </div>
                <div ref={screenRef} className="flex-1 overflow-y-auto p-3">
                  <div className="bg-white rounded-2xl border border-border p-4">
                    <p className="text-lg font-bold text-text-primary mb-2 flex items-center gap-2">
                      <span>{task.icon}</span>
                      <span className="truncate">{task.name || <span className="italic text-text-muted font-normal">Untitled task</span>}</span>
                    </p>
                    <TaskBody task={task} answers={answers} setAnswer={setAnswer} selectedFieldId={selectedFieldId} onSelectField={onSelectField} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 p-3 bg-white border-t border-border shrink-0">
                  <button disabled={idx === 0} onClick={() => onSelectTask(tasks[idx - 1].id)}
                    className="h-9 rounded-xl border border-border text-md font-semibold text-text-secondary flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer">
                    <ChevronLeft size={14} /> Back
                  </button>
                  <button onClick={() => idx < tasks.length - 1 && onSelectTask(tasks[idx + 1].id)}
                    className="h-9 rounded-xl bg-accent text-white text-md font-semibold flex items-center justify-center gap-1 cursor-pointer">
                    {idx < tasks.length - 1 ? <>Next <ChevronRight size={14} /></> : <><Check size={14} /> Submit</>}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div ref={screenRef} className="flex-1 overflow-y-auto p-3 space-y-3">
                  {tasks.map((t, i) => (
                    <div key={t.id} data-preview-task={t.id} onClickCapture={() => t.id !== selectedTaskId && onSelectTask(t.id)}
                      className={`bg-white rounded-2xl border overflow-hidden ${t.id === selectedTaskId ? "border-accent/50" : "border-border"}`}>
                      <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-border bg-surface-hover">
                        <span className="w-[18px] h-[18px] rounded-full bg-accent text-white text-2xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                        <span className="text-md font-bold text-text-primary truncate">{t.name || "Untitled task"}</span>
                      </div>
                      <div className="p-3.5">
                        <TaskBody task={t} answers={answers} setAnswer={setAnswer} selectedFieldId={selectedFieldId} onSelectField={onSelectField} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="p-3 bg-white border-t border-border shrink-0">
                  <div className="h-9 rounded-xl bg-accent text-white text-md font-semibold flex items-center justify-center gap-1"><Check size={14} /> Submit Job</div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Auto-captured */}
        <div className="mt-5 rounded-lg bg-white border border-border px-3.5 py-3">
          <p className="text-base font-semibold text-text-secondary mb-2">Recorded automatically with every submission</p>
          <div className="grid grid-cols-2 gap-y-1.5 gap-x-3">
            {AUTO_FIELDS.map((af) => {
              const AIcon = af.icon;
              return <span key={af.label} className="flex items-center gap-1.5 text-base text-text-muted"><AIcon size={12} /> {af.label}</span>;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
