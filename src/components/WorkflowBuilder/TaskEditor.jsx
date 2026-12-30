import { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, Check, ChevronDown, ChevronUp, CornerDownRight, GripVertical, Plus } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { TASK_ICONS, fieldType, fieldFromText, photoRuleSummary, resultRuleSummary, showIfSummary } from "./model";
import { Switch } from "./QuestionEditor";
import { useSites } from "@/lib/queries";

// Limits a task to sites of the chosen types. Nothing chosen means every site gets the task.
function SiteTypePicker({ value, onChange }) {
  const { data: sites = [] } = useSites();
  const chosen = value || [];
  const types = [...new Set([...sites.map((s) => (s.site_type || "").trim()).filter(Boolean), ...chosen])].sort();
  const toggle = (t) => {
    const next = chosen.includes(t) ? chosen.filter((x) => x !== t) : [...chosen, t];
    onChange(next.length ? next : undefined);
  };
  return (
    <div className="mt-2 rounded-lg border border-border bg-white px-3.5 py-3">
      <p className="text-lg lg:text-md font-semibold text-text-primary">Only for these site types</p>
      <p className="text-base text-text-muted mt-0.5">
        {chosen.length
          ? `Only jobs at ${chosen.join(" or ")} sites get this task. Other sites do not see it.`
          : "Every site gets this task. Choose one or more types to limit it."}
      </p>
      {types.length === 0 ? (
        <p className="text-base text-text-muted mt-2">No site has a type yet. Set the type on a site first.</p>
      ) : (
        <div role="group" aria-label="Site types that get this task" className="flex flex-wrap gap-1.5 mt-2.5">
          {types.map((t) => {
            const on = chosen.includes(t);
            return (
              <button key={t} type="button" aria-pressed={on} onClick={() => toggle(t)}
                className={`h-9 px-3.5 rounded-full border text-md font-semibold transition-colors cursor-pointer ${on ? "bg-accent-light text-accent border-accent/25" : "bg-white text-text-secondary border-border hover:border-border-hover"}`}>
                {t}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function IconPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Change task icon"
        title="Change icon"
        className="w-11 h-11 rounded-xl bg-white border border-border text-[22px] leading-none flex items-center justify-center hover:border-border-hover transition-colors cursor-pointer"
      >
        {value || "📋"}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full mt-1.5 z-30 w-[264px] bg-white rounded-xl border border-border shadow-[0_10px_32px_rgba(0,0,0,0.07),0_2px_8px_rgba(0,0,0,0.03)] p-2.5">
            <div className="grid grid-cols-8 gap-0.5">
              {TASK_ICONS.map((ic) => (
                <button key={ic} type="button" onClick={() => { onChange(ic); setOpen(false); }}
                  className={`h-8 rounded-md text-[17px] leading-none hover:bg-canvas cursor-pointer ${ic === value ? "bg-accent-light" : ""}`}>
                  {ic}
                </button>
              ))}
            </div>
            <input
              value={value}
              onChange={(e) => onChange(e.target.value)}
              maxLength={4}
              aria-label="Type an emoji"
              placeholder="Or type an emoji"
              className="mt-2 w-full h-9 rounded-md border border-border px-2 text-[16px] lg:text-md focus:outline-none focus:border-accent"
            />
          </div>
        </>
      )}
    </div>
  );
}

// One question in the list. Clicking it opens its settings right there; clicking another question moves the editor to that one.
function QuestionRow({ task, field, index, selected, issues, onSelect, editor }) {
  const rowRef = useRef(null);
  const open = selected && !!editor;
  useEffect(() => {
    if (open) rowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: field.id });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : "auto", position: "relative" };
  const meta = fieldType(field.type);
  const options = field.type === "photo_list"
    ? [`${(field.shots || []).length} ${(field.shots || []).length === 1 ? "photo" : "photos"} listed`]
    : (field.options || []).filter((o) => o.trim());
  const ruleText = photoRuleSummary(field);
  const resultText = resultRuleSummary(field);
  const showIfText = showIfSummary(task, field);

  return (
    <div
      ref={(el) => { setNodeRef(el); rowRef.current = el; }}
      style={style}
      data-field-id={field.id}
      className={`flex items-stretch rounded-xl border bg-white transition-shadow duration-200 ${isDragging ? "shadow-[0_10px_32px_rgba(0,0,0,0.1)]" : ""} ${
        issues ? "border-[#FCA5A5]" : selected ? "border-accent shadow-[0_0_0_3px_var(--color-accent-light)]" : "border-border hover:border-border-hover"
      }`}
    >
      <span {...attributes} {...listeners} aria-label="Drag to reorder" className={`flex ${open ? "items-start pt-5" : "items-center"} pl-2 pr-1 cursor-grab active:cursor-grabbing touch-none text-text-disabled hover:text-text-muted`}>
        <GripVertical size={16} />
      </span>
      {open ? (
        <div className="relative flex-1 min-w-0 py-4 pr-4 pl-1.5">
          <button type="button" onClick={onSelect} aria-label="Close question" title="Close" className="absolute top-2 right-2 w-9 h-9 flex items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-canvas cursor-pointer">
            <ChevronUp size={18} />
          </button>
          {editor}
        </div>
      ) : (
      <button type="button" onClick={onSelect} aria-expanded={false} className="flex-1 min-w-0 flex items-start gap-2.5 py-3 pr-3 text-left cursor-pointer rounded-r-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30">
        <span className="w-5 shrink-0 text-md font-semibold text-text-muted leading-[1.4]">{index + 1}</span>
        <span className="flex-1 min-w-0">
          <span className={`block text-xl lg:text-lg leading-[1.4] ${field.label ? "text-text-primary font-medium" : "text-text-muted italic"}`}>
            {field.label || "Untitled question"}
            {field.required && <span className="text-[#DC2626] not-italic" title="The agent must answer this"> *</span>}
          </span>
          <span className="flex flex-wrap gap-1.5 mt-1.5">
            {showIfText && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-light text-accent text-base lg:text-sm font-semibold max-w-full truncate">
                <CornerDownRight size={11} className="shrink-0" /> {showIfText}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-full bg-canvas text-base lg:text-sm font-semibold text-text-secondary max-w-full truncate">
              {meta.label}{options.length ? ` · ${options.join(", ")}` : ""}
            </span>
            {ruleText && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-base lg:text-sm font-semibold">
                <Camera size={11} /> {ruleText}
              </span>
            )}
            {resultText && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#15803D] text-base lg:text-sm font-semibold">
                <Check size={11} /> {resultText}
              </span>
            )}
          </span>
          {issues ? <span className="flex items-center gap-1 mt-1.5 text-base text-[#DC2626] font-medium"><AlertCircle size={12} /> {issues[0]}</span> : null}
        </span>
        <ChevronDown size={16} className="shrink-0 mt-1 text-text-disabled" />
      </button>
      )}
    </div>
  );
}

function PasteDialog({ onAdd, onClose }) {
  const [text, setText] = useState("");
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div role="dialog" aria-labelledby="paste-title" className="relative w-full sm:max-w-[520px] bg-white rounded-t-2xl sm:rounded-2xl p-5 space-y-3 shadow-[0_20px_48px_rgba(0,0,0,0.12)]">
        <h3 id="paste-title" className="text-2xl font-bold text-text-primary">Paste a list of questions</h3>
        <p className="text-md text-text-secondary">One question per line. Lines starting with “Photo” become photo questions, the rest Yes / No.</p>
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Questions, one per line"
          rows={7}
          placeholder={"Is the earthing connected?\nPhoto of the meter reading\nIs the area clean?"}
          className="w-full rounded-lg border-[1.5px] border-border bg-white px-3.5 py-2.5 text-[16px] lg:text-lg text-text-primary placeholder:text-text-disabled focus:border-accent focus:outline-none focus:shadow-[0_0_0_3px_var(--color-accent-light)]"
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={!lines.length} onClick={() => onAdd(lines)}>
            {lines.length ? `Add ${lines.length} question${lines.length === 1 ? "" : "s"}` : "Add questions"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function TaskEditor({ task, index, total, issues, showIssues, selectedFieldId, onSelectField, onChange, editor }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [draft, setDraft] = useState("");
  const [showDesc, setShowDesc] = useState(!!task.description);
  const [pasting, setPasting] = useState(false);
  const scrollRef = useRef(null);
  const update = (patch) => onChange({ ...task, ...patch });
  const fieldIssues = (showIssues && issues?.fields) || {};
  const nameMissing = showIssues && !task.name?.trim();

  function addQuestions(texts) {
    const added = texts.map((t) => t.trim()).filter(Boolean).map(fieldFromText);
    if (!added.length) return;
    update({ fields: [...task.fields, ...added] });
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }));
  }
  function handleDragEnd({ active, over }) {
    if (!over || active.id === over.id) return;
    const from = task.fields.findIndex((f) => f.id === active.id);
    const to = task.fields.findIndex((f) => f.id === over.id);
    update({ fields: arrayMove(task.fields, from, to) });
  }

  return (
    <div className="flex flex-col h-full">
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-[720px] mx-auto px-4 sm:px-8 pt-5 pb-4">
          <p className="text-sm font-bold uppercase tracking-[0.8px] text-text-muted mb-2">Task {index + 1} of {total}</p>

          <div className="flex items-center gap-3">
            <IconPicker value={task.icon} onChange={(icon) => update({ icon })} />
            <input
              value={task.name}
              onChange={(e) => update({ name: e.target.value })}
              placeholder="Name this task"
              aria-label="Task name"
              autoFocus={!task.name}
              className={`flex-1 min-w-0 h-11 bg-transparent text-[20px] lg:text-4xl font-bold tracking-[-0.3px] text-text-primary placeholder:text-text-disabled placeholder:font-semibold rounded-lg px-2 border-[1.5px] border-transparent hover:border-border focus:border-accent focus:bg-white focus:outline-none focus:shadow-[0_0_0_3px_var(--color-accent-light)] transition-all ${nameMissing ? "!border-[#FCA5A5]" : ""}`}
            />
          </div>
          {nameMissing && <p className="flex items-center gap-1 text-base text-[#DC2626] mt-1"><AlertCircle size={12} /> Give this task a name</p>}

          {showDesc ? (
            <textarea
              value={task.description || ""}
              onChange={(e) => update({ description: e.target.value })}
              rows={2}
              autoFocus={!task.description}
              aria-label="Instructions for the agent"
              placeholder="Instructions for the agent, e.g. Stand at the main gate so the whole shelter is in frame."
              className="mt-3 w-full rounded-lg border-[1.5px] border-border bg-white px-3.5 py-2.5 text-[16px] lg:text-lg text-text-primary placeholder:text-text-disabled resize-none focus:border-accent focus:outline-none focus:shadow-[0_0_0_3px_var(--color-accent-light)] transition-all"
            />
          ) : (
            <button type="button" onClick={() => setShowDesc(true)} className="flex items-center gap-1 h-9 mt-1 text-md font-semibold text-accent hover:text-accent-hover cursor-pointer">
              <Plus size={13} /> Add instructions for the agent
            </button>
          )}

          <div className="flex items-center justify-between gap-4 mt-2 rounded-lg border border-border bg-white px-3.5 py-3">
            <div className="min-w-0">
              <p className="text-lg lg:text-md font-semibold text-text-primary">Repeat for each operator (OPCO) at the site</p>
              <p className="text-base text-text-muted mt-0.5">
                {task.repeat_for === "opco"
                  ? "The agent gets this task once per operator on the site, with the operator's name in the title. A site with no operators does not get it."
                  : "Turn on for checks that are done separately for every operator, such as a customer cabinet."}
              </p>
            </div>
            <Switch checked={task.repeat_for === "opco"} onChange={(v) => update({ repeat_for: v ? "opco" : undefined })} label="Repeat for each operator at the site" />
          </div>

          <SiteTypePicker value={task.site_types} onChange={(v) => update({ site_types: v })} />

          <div className="mt-4">
            {task.fields.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-white px-5 py-10 text-center">
                <p className="text-xl font-semibold text-text-primary">No questions yet</p>
                <p className="text-md text-text-secondary mt-1">Type the first question below and press Enter.</p>
              </div>
            ) : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={task.fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-2">
                    {task.fields.map((f, i) => (
                      <QuestionRow
                        key={f.id}
                        task={task}
                        field={f}
                        index={i}
                        selected={f.id === selectedFieldId}
                        issues={fieldIssues[f.id]}
                        onSelect={() => onSelectField(f.id === selectedFieldId ? null : f.id)}
                        editor={f.id === selectedFieldId ? editor : null}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </div>
        </div>
      </div>

      {/* Type a question, press Enter, type the next one. */}
      <form
        className="shrink-0 bg-white border-t border-border"
        onSubmit={(e) => { e.preventDefault(); addQuestions([draft]); setDraft(""); }}
      >
        <div className="max-w-[720px] mx-auto px-4 sm:px-8 pt-3 pb-2">
          <div className="flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-label="New question"
              placeholder="Type the next question"
              autoComplete="off"
              enterKeyHint="done"
              className="flex-1 min-w-0 h-12 lg:h-[42px] rounded-lg border-[1.5px] border-border-hover bg-white px-3.5 text-[16px] lg:text-lg text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none focus:shadow-[0_0_0_3px_var(--color-accent-light)] transition-all"
            />
            <Button type="submit" disabled={!draft.trim()} className="!h-12 lg:!h-[42px] gap-1.5"><Plus size={15} /> Add</Button>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-base lg:text-sm text-text-secondary">Press Enter to add. Added as Yes / No; tap a question to change it.</p>
            <button type="button" onClick={() => setPasting(true)} className="h-10 shrink-0 text-md font-semibold text-accent hover:text-accent-hover cursor-pointer">Paste a list</button>
          </div>
        </div>
      </form>

      {pasting && <PasteDialog onClose={() => setPasting(false)} onAdd={(lines) => { addQuestions(lines); setPasting(false); }} />}
    </div>
  );
}
