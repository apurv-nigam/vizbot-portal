import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Minus, Plus, X, AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FIELD_TYPES, supportsPhotoRule, supportsResultRule, answerChoices, defaultPhotoRule, changeType, expectedText, showIfSources, shortLabel, newShot, shotCount, MAX_SHOT_PHOTOS } from "./model";

// 16px on phones stops iOS zooming the page when an input is focused.
const INPUT = "!text-[16px] lg:!text-lg";
const LABEL = "block text-md lg:text-base font-semibold text-text-secondary mb-1.5";

export function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[26px] w-[44px] lg:h-[20px] lg:w-[36px] shrink-0 rounded-full transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 ${checked ? "bg-accent" : "bg-border-hover"}`}
    >
      <span className={`absolute top-[2px] left-[2px] h-[22px] w-[22px] lg:h-4 lg:w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${checked ? "translate-x-[18px] lg:translate-x-4" : ""}`} />
    </button>
  );
}

const pill = (on) =>
  `h-11 lg:h-9 px-3.5 lg:px-3 rounded-lg border-[1.5px] text-lg lg:text-md cursor-pointer transition-colors ${
    on ? "border-accent bg-accent-light text-accent font-semibold" : "border-border bg-white text-text-primary font-medium hover:border-border-hover"
  }`;

function OptionsEditor({ field, onChange, showIssues }) {
  const options = field.options || [];

  // Keep the photo rule and the pass rule pointing at the same choices when they are renamed or removed.
  function rules(change) {
    const photo = field.photo_rule && { ...field.photo_rule, when: change(field.photo_rule.when) };
    const result = field.result_rule && { pass: change(field.result_rule.pass || []) };
    return { ...(photo && { photo_rule: photo }), ...(result && { result_rule: result }) };
  }
  function rename(i, value) {
    const old = options[i];
    onChange({ options: options.map((o, j) => (j === i ? value : o)), ...rules((list) => list.map((w) => (w === old ? value : w))) });
  }
  function remove(i) {
    const old = options[i];
    onChange({ options: options.filter((_, j) => j !== i), ...rules((list) => list.filter((w) => w !== old)) });
  }

  return (
    <div>
      <p className={LABEL}>Choices</p>
      <div className="space-y-1.5" data-options>
        {options.map((opt, i) => (
          <div key={i} className="flex items-center gap-1">
            <Input
              value={opt}
              onChange={(e) => rename(i, e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const list = e.target.closest("[data-options]");
                onChange({ options: [...options.slice(0, i + 1), "", ...options.slice(i + 1)] });
                requestAnimationFrame(() => list?.querySelectorAll("input")[i + 1]?.focus());
              }}
              aria-label={`Choice ${i + 1}`}
              placeholder={`Choice ${i + 1}`}
              className={`${INPUT} flex-1 ${showIssues && !opt.trim() ? "!border-[#FCA5A5]" : ""}`}
            />
            <button type="button" aria-label={`Remove choice ${i + 1}`} onClick={() => remove(i)} className="w-11 h-11 lg:w-9 lg:h-9 shrink-0 flex items-center justify-center rounded-lg text-text-muted hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer">
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => onChange({ options: [...options, ""] })} className="flex items-center gap-1 h-11 lg:h-8 text-lg lg:text-md font-semibold text-accent hover:text-accent-hover cursor-pointer">
        <Plus size={14} /> Add choice
      </button>
    </div>
  );
}

// The photos of a photo list: what each should show, and how many of it.
function ShotsEditor({ field, onChange, showIssues }) {
  const shots = field.shots || [];
  const set = (next) => onChange({ shots: next });
  const change = (i, patch) => set(shots.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i, d) => { const next = [...shots]; [next[i], next[i + d]] = [next[i + d], next[i]]; set(next); };
  const iconBtn = "w-11 h-11 lg:w-8 lg:h-8 shrink-0 flex items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-canvas disabled:opacity-30 disabled:pointer-events-none cursor-pointer";

  return (
    <div>
      <p className={LABEL}>Photos to take</p>
      <ol className="space-y-2" data-shots>
        {shots.map((s, i) => (
          <li key={s.id} className="rounded-xl border border-border p-2 space-y-2">
            <div className="flex items-center gap-1">
              <span className="w-6 shrink-0 text-center text-md font-semibold text-text-muted">{i + 1}</span>
              <Input
                value={s.label}
                autoFocus={!s.label && i === shots.length - 1 && shots.length > 1}
                onChange={(e) => change(i, { label: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  set([...shots.slice(0, i + 1), newShot(), ...shots.slice(i + 1)]);
                }}
                aria-label={`Photo ${i + 1}: what it should show`}
                placeholder="e.g. From the gate, the ground"
                className={`${INPUT} flex-1 ${showIssues && !s.label?.trim() ? "!border-[#FCA5A5]" : ""}`}
              />
              <button type="button" aria-label={`Remove photo ${i + 1}`} disabled={shots.length === 1} onClick={() => set(shots.filter((_, j) => j !== i))} className={`${iconBtn} hover:!text-[#DC2626] hover:!bg-[#FEF2F2]`}><X size={15} /></button>
            </div>
            <div className="flex items-center gap-1 pl-7">
              <span className="text-md text-text-secondary mr-1">How many</span>
              <button type="button" aria-label={`Fewer of photo ${i + 1}`} disabled={shotCount(s) <= 1} onClick={() => change(i, { count: shotCount(s) - 1 })} className={iconBtn}><Minus size={14} /></button>
              <span className="w-7 text-center text-lg lg:text-md font-semibold tabular-nums" aria-live="polite">{shotCount(s)}</span>
              <button type="button" aria-label={`More of photo ${i + 1}`} disabled={shotCount(s) >= MAX_SHOT_PHOTOS} onClick={() => change(i, { count: shotCount(s) + 1 })} className={iconBtn}><Plus size={14} /></button>
              <span className="flex-1" />
              <button type="button" aria-label={`Move photo ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn}><ArrowUp size={14} /></button>
              <button type="button" aria-label={`Move photo ${i + 1} down`} disabled={i === shots.length - 1} onClick={() => move(i, 1)} className={iconBtn}><ArrowDown size={14} /></button>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" onClick={() => set([...shots, newShot()])} className="flex items-center gap-1 h-11 lg:h-8 text-lg lg:text-md font-semibold text-accent hover:text-accent-hover cursor-pointer">
        <Plus size={14} /> Add photo
      </button>
      <p className="text-base text-text-muted">The agent takes each photo in this order. Each one is labelled with its name on the job page.</p>
    </div>
  );
}

function PhotoRule({ field, onChange }) {
  const rule = field.photo_rule;
  const choices = answerChoices(field);
  const single = field.type === "boolean";

  function toggle(value) {
    const when = single ? [value] : rule.when.includes(value) ? rule.when.filter((w) => w !== value) : [...rule.when, value];
    onChange({ photo_rule: { ...rule, when } });
  }

  return (
    <div className="rounded-xl bg-canvas p-3 space-y-3">
      <div className="flex items-center gap-3 min-h-[28px]">
        <p className="flex-1 text-lg lg:text-md font-medium text-text-primary">Ask for a photo for some answers</p>
        {/* undefined is dropped when the workflow is saved, so switching off removes the rule */}
        <Switch checked={!!rule} label="Ask for a photo for some answers" onChange={(v) => onChange({ photo_rule: v ? defaultPhotoRule(field) : undefined })} />
      </div>
      {rule && (
        <>
          <div>
            <p className={LABEL}>Ask for a photo when the answer is</p>
            {choices.length === 0 ? (
              <p className="text-md text-text-muted">Add the choices above first.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {choices.map((c) => (
                  <button type="button" key={String(c.value)} aria-pressed={rule.when.includes(c.value)} onClick={() => toggle(c.value)} className={pill(rule.when.includes(c.value))}>
                    {c.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label htmlFor={`prompt_${field.id}`} className={LABEL}>What should the photo show? <span className="font-normal text-text-muted">(optional)</span></label>
            <Input
              id={`prompt_${field.id}`}
              value={rule.label || ""}
              onChange={(e) => onChange({ photo_rule: { ...rule, label: e.target.value } })}
              placeholder="e.g. Photo of the damage"
              className={INPUT}
            />
          </div>
        </>
      )}
    </div>
  );
}

// Ask this question only after an earlier question of the task gets certain answers.
function ShowIfRule({ task, field, onChange }) {
  const rule = field.show_if;
  const sources = showIfSources(task, field);
  const source = rule && task.fields.find((f) => f.id === rule.field);
  if (!rule && sources.length === 0) return null;
  const choices = source ? answerChoices(source) : [];
  const when = rule?.when || [];

  function pickSource(id) {
    const next = task.fields.find((f) => f.id === id);
    // A Yes / No question usually decides on Yes.
    onChange({ show_if: { field: id, when: next?.type === "boolean" ? [true] : answerChoices(next || {}).slice(0, 1).map((c) => c.value) } });
  }
  function toggle(value) {
    onChange({ show_if: { ...rule, when: when.includes(value) ? when.filter((w) => w !== value) : [...when, value] } });
  }

  return (
    <div className="rounded-xl bg-canvas p-3 space-y-3">
      <div className="flex items-center gap-3 min-h-[28px]">
        <p className="flex-1 text-lg lg:text-md font-medium text-text-primary">Only ask after an earlier answer</p>
        {/* undefined is dropped when the workflow is saved, so switching off removes the rule */}
        <Switch checked={!!rule} label="Only ask after an earlier answer" onChange={(v) => (v ? pickSource(sources[0]?.id) : onChange({ show_if: undefined }))} />
      </div>
      {rule && (
        <>
          <div>
            <label htmlFor={`showif_${field.id}`} className={LABEL}>Ask this question when</label>
            <select
              id={`showif_${field.id}`}
              value={source ? source.id : ""}
              onChange={(e) => pickSource(e.target.value)}
              className="w-full h-11 lg:h-9 rounded-lg border-[1.5px] border-border bg-white px-2.5 text-[16px] lg:text-md text-text-primary cursor-pointer"
            >
              {!source && <option value="">Pick an earlier question</option>}
              {sources.map((f) => <option key={f.id} value={f.id}>{shortLabel(f) || "Untitled question"}</option>)}
            </select>
          </div>
          {source && (
            <div>
              <p className={LABEL}>is answered</p>
              <div className="flex flex-wrap gap-2">
                {choices.map((c) => (
                  <button type="button" key={String(c.value)} aria-pressed={when.includes(c.value)} onClick={() => toggle(c.value)} className={pill(when.includes(c.value))}>
                    {c.label}
                  </button>
                ))}
              </div>
              <p className="text-base text-text-muted mt-1.5">Otherwise the agent skips this question, even if it must be answered.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Which answers pass. Any other answer is shown as needing attention on the finished inspection.
function PassRule({ field, onChange }) {
  const pass = field.result_rule?.pass || [];
  const choices = answerChoices(field);
  if (choices.length === 0) return null;

  function toggle(value) {
    const next = pass.includes(value) ? pass.filter((v) => v !== value) : [...pass, value];
    // undefined is dropped when the workflow is saved, so clearing every answer removes the rule
    onChange({ result_rule: next.length ? { pass: next } : undefined });
  }

  return (
    <div>
      <p className={LABEL}>Pass when the answer is</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Pass when the answer is">
        {choices.map((c) => {
          const on = pass.includes(c.value);
          return (
            <button type="button" role="checkbox" key={String(c.value)} aria-checked={on} onClick={() => toggle(c.value)}
              className={`inline-flex items-center gap-2 h-11 lg:h-9 px-3.5 lg:px-3 rounded-lg border-[1.5px] text-lg lg:text-md cursor-pointer transition-colors ${on ? "border-[#16A34A] bg-[#ECFDF5] text-[#15803D] font-semibold" : "border-border bg-white text-text-primary font-medium hover:border-border-hover"}`}>
              <span aria-hidden="true" className={`w-[18px] h-[18px] lg:w-4 lg:h-4 shrink-0 rounded-[5px] border-[1.5px] flex items-center justify-center ${on ? "bg-[#16A34A] border-[#16A34A] text-white" : "bg-white border-border-hover"}`}>
                {on && <Check size={12} strokeWidth={3} />}
              </span>
              {c.label}
            </button>
          );
        })}
      </div>
      <p className="text-base text-text-muted mt-1.5">
        {pass.length ? "Any other answer is marked as needing attention." : "Tick every answer that counts as a pass. Leave all unticked if this question is not judged."}
      </p>
    </div>
  );
}

// The expected range of a reading. A number outside it is shown as needing attention on the finished inspection.
function RangeRule({ field, onChange }) {
  const rule = field.result_rule || {};
  const [text, setText] = useState({ min: rule.min ?? "", max: rule.max ?? "" });

  function set(key, raw) {
    const nextText = { ...text, [key]: raw };
    setText(nextText);
    const num = (v) => (String(v).trim() === "" || Number.isNaN(Number(v)) ? undefined : Number(v));
    const min = num(nextText.min), max = num(nextText.max);
    // undefined is dropped when the workflow is saved, so clearing both ends removes the range
    onChange({ result_rule: min === undefined && max === undefined ? undefined : { ...(min !== undefined && { min }), ...(max !== undefined && { max }) } });
  }

  const summary = expectedText(field);
  return (
    <div>
      <p className={LABEL}>Expected range</p>
      <div className="flex items-center gap-2">
        <Input type="number" inputMode="decimal" step="any" value={text.min} onChange={(e) => set("min", e.target.value)} aria-label="Lowest expected value" placeholder="Lowest" className={`${INPUT} flex-1 min-w-0`} />
        <span className="text-md text-text-muted">to</span>
        <Input type="number" inputMode="decimal" step="any" value={text.max} onChange={(e) => set("max", e.target.value)} aria-label="Highest expected value" placeholder="Highest" className={`${INPUT} flex-1 min-w-0`} />
      </div>
      <p className="text-base text-text-muted mt-1.5">
        {summary ? `${summary}. Any other reading is marked as needing attention.` : "Optional. Fill in one or both ends to flag readings outside the range."}
      </p>
    </div>
  );
}

// Everything about one question. Shown inside the question's own row in the list when it is opened.
export default function QuestionEditor({ task, field, index, count, issues, showIssues, onChange, onDuplicate, onDelete, onMove, onClose }) {
  const update = (patch) => onChange({ ...field, ...patch });
  const flagged = showIssues && issues?.length;

  return (
    <div className="space-y-5">
      <div>
        <label htmlFor={`label_${field.id}`} className={`${LABEL} pr-10`}>Question {index + 1}</label>
        <Input
          id={`label_${field.id}`}
          autoFocus={!field.label}
          value={field.label}
          onChange={(e) => update({ label: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && onClose?.()}
          placeholder="e.g. Is the gate locked?"
          className={`${INPUT} ${showIssues && !field.label?.trim() ? "!border-[#FCA5A5]" : ""}`}
        />
      </div>

      <div>
        <label htmlFor={`short_${field.id}`} className={LABEL}>Short name for reports</label>
        <Input
          id={`short_${field.id}`}
          value={field.short_label || ""}
          onChange={(e) => update({ short_label: e.target.value || undefined })}
          maxLength={60}
          placeholder="e.g. Gate lock"
          className={INPUT}
        />
        <p className="text-base text-text-muted mt-1.5">Optional. The job summary shows this instead of the full question.</p>
      </div>

      <div>
        <p className={LABEL}>The agent answers with</p>
        <div className="flex flex-wrap gap-2">
          {FIELD_TYPES.map((ft) => (
            <button type="button" key={ft.value} aria-pressed={field.type === ft.value} onClick={() => onChange(changeType(field, ft.value))} className={pill(field.type === ft.value)}>
              {ft.label}
            </button>
          ))}
        </div>
      </div>

      {(field.type === "single_select" || field.type === "multi_select") && <OptionsEditor field={field} onChange={update} showIssues={showIssues} />}

      {field.type === "photo_list" && <ShotsEditor field={field} onChange={update} showIssues={showIssues} />}

      <div className="flex items-center gap-3 min-h-[28px]">
        <p className="flex-1 text-lg lg:text-md font-medium text-text-primary">Agent must answer this</p>
        <Switch checked={!!field.required} onChange={(v) => update({ required: v })} label="Agent must answer this" />
      </div>

      {task && <ShowIfRule task={task} field={field} onChange={update} />}

      {supportsResultRule(field) && <PassRule field={field} onChange={update} />}

      {field.type === "number" && <RangeRule field={field} onChange={update} />}

      {supportsPhotoRule(field) && <PhotoRule field={field} onChange={update} />}

      {flagged ? (
        <ul className="text-md text-[#DC2626] space-y-1">
          {issues.map((m) => <li key={m} className="flex items-center gap-1.5"><AlertCircle size={13} /> {m}</li>)}
        </ul>
      ) : null}

      <div className="flex items-center gap-1 pt-1">
        <button type="button" onClick={onDelete} className="h-11 lg:h-9 px-2 text-lg lg:text-md font-semibold text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg cursor-pointer">Delete</button>
        <button type="button" onClick={onDuplicate} className="h-11 lg:h-9 px-2 text-lg lg:text-md font-semibold text-accent hover:bg-accent-light rounded-lg cursor-pointer">Duplicate</button>
        <button type="button" aria-label="Move question up" disabled={index === 0} onClick={() => onMove(-1)} className="w-11 h-11 lg:w-9 lg:h-9 flex items-center justify-center rounded-lg text-text-secondary hover:bg-canvas disabled:opacity-30 disabled:pointer-events-none cursor-pointer"><ArrowUp size={16} /></button>
        <button type="button" aria-label="Move question down" disabled={index === count - 1} onClick={() => onMove(1)} className="w-11 h-11 lg:w-9 lg:h-9 flex items-center justify-center rounded-lg text-text-secondary hover:bg-canvas disabled:opacity-30 disabled:pointer-events-none cursor-pointer"><ArrowDown size={16} /></button>
        <Button onClick={onClose} className="ml-auto !h-11 lg:!h-9 !px-5 !text-lg lg:!text-md">Done</Button>
      </div>
    </div>
  );
}
