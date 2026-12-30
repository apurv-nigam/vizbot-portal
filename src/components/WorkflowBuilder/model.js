import {
  Camera, Images, List, CheckSquare, Type, Hash, ToggleLeft, Calendar, ScanBarcode,
  MapPin, Clock, Smartphone, User,
} from "lucide-react";

// Question types, in the order the builder offers them.
export const FIELD_TYPES = [
  { value: "image", label: "Photo", desc: "Camera or gallery", icon: Camera },
  { value: "photo_list", label: "Photo list", desc: "Several photos, each named", icon: Images },
  { value: "boolean", label: "Yes / No", desc: "A yes or no answer", icon: ToggleLeft },
  { value: "single_select", label: "Single choice", desc: "Pick one option", icon: List },
  { value: "multi_select", label: "Multiple choice", desc: "Pick any options", icon: CheckSquare },
  { value: "text", label: "Text", desc: "Free text", icon: Type },
  { value: "number", label: "Number", desc: "A numeric value", icon: Hash },
  { value: "date", label: "Date", desc: "Pick a date", icon: Calendar },
  { value: "barcode", label: "Barcode", desc: "Scan a barcode or QR", icon: ScanBarcode },
];

export const fieldType = (type) => FIELD_TYPES.find((t) => t.value === type) || FIELD_TYPES[0];

export const AUTO_FIELDS = [
  { icon: MapPin, label: "GPS location" },
  { icon: Clock, label: "Timestamp" },
  { icon: Smartphone, label: "Device info" },
  { icon: User, label: "Captured by" },
];

export const LAYOUTS = [
  { value: "multi_page", label: "One task per page" },
  { value: "single_page", label: "All tasks on one page" },
];

export const TASK_ICONS = ["📋", "📷", "🏠", "🔌", "⚡", "🔋", "🛢️", "🗼", "🔧", "🧯", "🚪", "📦", "🌡️", "🧹", "⚠️", "✅"];

const uid = () => `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function newTask() {
  return { id: `task_${uid()}`, name: "", icon: "📋", description: "", fields: [] };
}

export function newField(type) {
  const base = { id: `field_${uid()}`, label: "", type, required: true };
  if (type === "single_select" || type === "multi_select") base.options = ["", ""];
  if (type === "photo_list") base.shots = [newShot()];
  return base;
}

// ── Photo list ──
// One question asking for several photos, each with its own name and number:
//   field.shots = [{ id: "shot_…", label: "From the gate, the ground", count: 1 }, ...]
// The field app keeps each shot's photos next to the question, under shotKey(field, shot).
// The question is answered when every shot has at least its number of photos.

export const MAX_SHOT_PHOTOS = 10;
export const newShot = () => ({ id: `shot_${uid()}`, label: "", count: 1 });
export const shotKey = (field, shot) => `${field.id}__${shot.id}`;
export const shotCount = (shot) => Math.max(1, Math.min(MAX_SHOT_PHOTOS, Number(shot.count) || 1));

// Photos taken for one shot.
export function shotPhotos(field, shot, taskData) {
  const val = taskData?.[shotKey(field, shot)];
  return Array.isArray(val) ? val.filter(Boolean) : val ? [val] : [];
}

// Shots that have fewer photos than asked for.
export const shortShots = (field, taskData) => (field.shots || []).filter((s) => shotPhotos(field, s, taskData).length < shotCount(s));

export const copyField = (f) => ({ ...structuredClone(f), id: `field_${uid()}` });

export function copyTask(t) {
  const fields = t.fields.map(copyField);
  // "Only ask when" rules point at questions of the same task, so point them at the copies.
  const newId = Object.fromEntries(t.fields.map((f, i) => [f.id, fields[i].id]));
  for (const f of fields) if (f.show_if?.field && newId[f.show_if.field]) f.show_if = { ...f.show_if, field: newId[f.show_if.field] };
  return { ...structuredClone(t), id: `task_${uid()}`, name: t.name ? `${t.name} (copy)` : "", fields };
}

// ── Photo rule ──
// A question can ask the agent for a photo when they give certain answers:
//   field.photo_rule = { when: [<answer>, ...], label: "Photo of the issue" }
// Answers are stored the way the field app stores them: true/false for Yes/No, option text for choices.

export const supportsPhotoRule = (field) => ["boolean", "single_select", "multi_select"].includes(field.type);

export function answerChoices(field) {
  if (field.type === "boolean") return [{ value: true, label: "Yes" }, { value: false, label: "No" }];
  return (field.options || []).filter((o) => o.trim()).map((o) => ({ value: o, label: o }));
}

export function defaultPhotoRule(field) {
  return { when: field.type === "boolean" ? [false] : [], label: "" };
}

// True when the given answer should ask the agent for a photo.
export function photoTriggered(field, answer) {
  const when = field.photo_rule?.when;
  if (!when?.length) return false;
  // The field app shows an untouched Yes/No toggle as "No", so treat no answer as No.
  if (field.type === "boolean") return when.includes(!!answer);
  if (answer == null) return false;
  if (Array.isArray(answer)) return answer.some((a) => when.includes(a));
  return when.includes(answer);
}

export function photoRuleSummary(field) {
  const when = field.photo_rule?.when || [];
  const labels = answerChoices(field).filter((c) => when.includes(c.value)).map((c) => c.label);
  return labels.length ? `Photo if ${labels.join(" / ")}` : null;
}

// ── Only ask when ──
// A question can be asked only after an earlier question of the same task gets certain answers:
//   field.show_if = { field: "<id of the earlier question>", when: [<answer>, ...] }
// Until that question is answered, and when it gets any other answer, the question is skipped:
// the agent does not see it, it is not required, and the job page leaves it out.

export const supportsShowIf = supportsPhotoRule; // only a question with fixed answers can decide

// Earlier questions of the task that this question can depend on.
export function showIfSources(task, field) {
  const i = task.fields.findIndex((f) => f.id === field.id);
  return task.fields.slice(0, i < 0 ? task.fields.length : i).filter((f) => supportsShowIf(f) && f.show_if?.field !== field.id);
}

function answerMatches(field, answer, when) {
  if (answer === undefined || answer === null || answer === "" || (Array.isArray(answer) && !answer.length)) return false;
  // Older app versions saved Yes/No answers as text.
  if (field.type === "boolean") return when.includes(answer === true || ["yes", "true"].includes(String(answer).toLowerCase()));
  return Array.isArray(answer) ? answer.some((a) => when.includes(a)) : when.includes(answer);
}

// True when the agent is asked this question, given the task's answers so far.
export function isAsked(task, field, taskData, seen = []) {
  const rule = field.show_if;
  if (!rule?.field) return true;
  const source = (task.fields || []).find((f) => f.id === rule.field);
  if (!source || seen.includes(source.id)) return true; // the question it depended on is gone: always ask
  return isAsked(task, source, taskData, [...seen, field.id]) && answerMatches(source, taskData?.[source.id], rule.when || []);
}

const answered = (val) => val !== undefined && val !== null && val !== "" && !(Array.isArray(val) && !val.length);

// The task's questions the agent was asked. An answer that is there is always shown: the app never sends
// answers to skipped questions, and jobs filled in before a rule was added keep all their answers.
export function askedFields(task, taskData) {
  const fields = task.fields || [];
  return fields.filter((f) => {
    if (answered(taskData?.[f.id]) || (f.shots || []).some((s) => answered(taskData?.[shotKey(f, s)]))) return true;
    // A job filled in before this question existed answered the questions it now decides.
    if (fields.some((d) => d.show_if?.field === f.id && answered(taskData?.[d.id]))) return false;
    return isAsked(task, f, taskData);
  });
}

// The job's tasks with only the questions that were asked, so every count and list leaves the skipped ones out.
export const askedTasks = (tasks, submissions) =>
  (tasks || []).map((t) => ({ ...t, fields: askedFields(t, submissions?.[t.id]) }));

export function showIfSummary(task, field) {
  const rule = field.show_if;
  const source = rule?.field && task.fields.find((f) => f.id === rule.field);
  if (!source) return null;
  const labels = answerChoices(source).filter((c) => (rule.when || []).includes(c.value)).map((c) => c.label);
  return `Only if "${shortLabel(source)}" is ${labels.join(" / ") || "…"}`;
}

// ── Pass rule ──
// Says which answers pass, so a finished inspection can be read at a glance:
//   field.result_rule = { pass: [<answer>, ...] }
// Any other answer needs attention. A question with no rule is not judged.
// A number question has an expected range instead: field.result_rule = { min, max } (either end may be left out).
// A reading outside the range needs attention.

export const supportsResultRule = supportsPhotoRule;

// The name a question goes by in the job summary: its short name when one is set, otherwise the full question.
export const shortLabel = (field) => field.short_label?.trim() || field.label;

const isNum = (v) => typeof v === "number" && Number.isFinite(v);

// The expected range of a number question: { min, max } with either end possibly missing, or null when none is set.
export function numberRange(field) {
  const r = field.result_rule;
  if (field.type !== "number" || !r) return null;
  const min = isNum(r.min) ? r.min : null;
  const max = isNum(r.max) ? r.max : null;
  return min == null && max == null ? null : { min, max };
}

// "Expected 44 to 56", "Expected 2 or more", "Expected 5 or less"; null when the question has no range.
export function expectedText(field) {
  const r = numberRange(field);
  if (!r) return null;
  if (r.min != null && r.max != null) return r.min === r.max ? `Expected ${r.min}` : `Expected ${r.min} to ${r.max}`;
  return r.min != null ? `Expected ${r.min} or more` : `Expected ${r.max} or less`;
}

// "pass", "fail" or null (not answered, or the question has no rule).
export function answerResult(field, answer) {
  if (answer === undefined || answer === null || answer === "") return null;
  if (field.type === "number") {
    const range = numberRange(field);
    const n = Number(answer);
    if (!range || Number.isNaN(n)) return null;
    return (range.min == null || n >= range.min) && (range.max == null || n <= range.max) ? "pass" : "fail";
  }
  const pass = field.result_rule?.pass;
  if (!pass?.length) return null;
  // Older app versions saved Yes/No answers as text.
  const values = field.type === "boolean"
    ? [answer === true || ["yes", "true"].includes(String(answer).toLowerCase())]
    : Array.isArray(answer) ? answer : [answer];
  if (!values.length) return null;
  return values.every((v) => pass.includes(v)) ? "pass" : "fail";
}

// Counts answers by the workflow's pass rule: { pass, fail }.
export function countResults(task, taskData) {
  const out = { pass: 0, fail: 0 };
  for (const f of task.fields || []) {
    const r = answerResult(f, taskData?.[f.id]);
    if (r) out[r] += 1;
  }
  return out;
}

export function resultRuleSummary(field) {
  if (field.type === "number") return expectedText(field);
  const pass = field.result_rule?.pass || [];
  const labels = answerChoices(field).filter((c) => pass.includes(c.value)).map((c) => c.label);
  return labels.length ? `Pass if ${labels.join(" / ")}` : null;
}

const isSelect = (type) => type === "single_select" || type === "multi_select";

// Switch a question to another answer type, keeping whatever still makes sense.
export function changeType(field, type) {
  if (type === field.type) return field;
  const next = { ...field, type };
  if (isSelect(type)) {
    if (!isSelect(field.type) || !next.options?.length) next.options = ["", ""];
  } else {
    delete next.options;
  }
  if (type === "photo_list") { if (!next.shots?.length) next.shots = [newShot()]; } else delete next.shots;
  if (field.photo_rule) {
    if (!supportsPhotoRule(next)) next.photo_rule = undefined;
    else if (!(isSelect(type) && isSelect(field.type))) next.photo_rule = { ...defaultPhotoRule(next), label: field.photo_rule.label || "" };
  }
  if (field.result_rule) {
    // Passing answers only carry over between the two kinds of choice question; a number range never carries over.
    if (!(isSelect(type) && isSelect(field.type))) next.result_rule = undefined;
  }
  return next;
}

// A question typed straight into the list: Yes / No unless it clearly asks for a photo.
export function fieldFromText(text) {
  return { ...newField(/^(photo|picture|image)\b/i.test(text) ? "image" : "boolean"), label: text };
}

// ── Validation ──
// Returns { [taskId]: { task: [msg], fields: { [fieldId]: [msg] } } } with only the entries that have problems.
export function validate(tasks) {
  const out = {};
  for (const t of tasks) {
    const taskMsgs = [];
    const fieldMsgs = {};
    if (!t.name?.trim()) taskMsgs.push("Give this task a name");
    for (const f of t.fields) {
      const m = [];
      if (!f.label?.trim()) m.push("Add a question label");
      if (f.type === "single_select" || f.type === "multi_select") {
        const opts = (f.options || []).map((o) => o.trim()).filter(Boolean);
        if (opts.length < 2) m.push("Add at least two options");
        if (new Set(opts).size !== opts.length) m.push("Options must be different from each other");
      }
      if (f.photo_rule && !f.photo_rule.when?.length) m.push("Pick which answers need a photo");
      if (f.type === "photo_list") {
        if (!f.shots?.length) m.push("Add at least one photo to the list");
        else if (f.shots.some((s) => !s.label?.trim())) m.push("Say what each photo in the list should show");
      }
      if (f.show_if) {
        const source = t.fields.find((x) => x.id === f.show_if.field);
        if (!source || !supportsShowIf(source) || t.fields.indexOf(source) > t.fields.indexOf(f)) m.push("Pick an earlier question for \"Only ask when\"");
        else if (!answerChoices(source).some((c) => (f.show_if.when || []).includes(c.value))) m.push("Pick which answers make this question appear");
      }
      const range = numberRange(f);
      if (range && range.min != null && range.max != null && range.min > range.max) m.push("The lowest expected value is above the highest");
      if (m.length) fieldMsgs[f.id] = m;
    }
    if (taskMsgs.length || Object.keys(fieldMsgs).length) out[t.id] = { task: taskMsgs, fields: fieldMsgs };
  }
  return out;
}

export const issueCount = (issues) =>
  Object.values(issues).reduce((n, v) => n + v.task.length + Object.values(v.fields).reduce((a, m) => a + m.length, 0), 0);
