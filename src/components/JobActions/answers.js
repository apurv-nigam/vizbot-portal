// Helpers for reading a job's answers. Shared by the job page and its task sections.
import { answerResult, shortShots, shotCount, shotPhotos } from "@/components/WorkflowBuilder/model";

// Photo questions: a single photo question, or a photo list with several named photos.
export const isPhotoField = (field) => field.type === "image" || field.type === "photo_list";

// The question has an answer: for a photo list, at least one photo.
export function fieldAnswered(field, taskData) {
  if (field.type === "photo_list") return (field.shots || []).some((s) => shotPhotos(field, s, taskData).length > 0);
  return hasAnswer(taskData?.[field.id]);
}

// The question has its full answer: for a photo list, every photo it asks for.
const fieldComplete = (field, taskData) =>
  field.type === "photo_list" ? shortShots(field, taskData).length === 0 : hasAnswer(taskData?.[field.id]);

// What is still missing from a photo list, e.g. ["From the gate (0 of 1)"].
export const missingShots = (field, taskData) =>
  shortShots(field, taskData).map((s) => `${s.label || "Photo"} (${shotPhotos(field, s, taskData).length} of ${shotCount(s)})`);

export function hasAnswer(val) {
  return val !== undefined && val !== null && val !== "" && !(Array.isArray(val) && val.length === 0);
}

export const isYes = (val) => val === true || ["yes", "true"].includes(String(val).toLowerCase());

// The field app keeps the proof photo for a question next to its answer, under this key.
const proofKey = (field) => `${field.id}__photo`;

// True when the workflow asks for a photo with this answer (the question's photo rule).
export function needsProof(field, val) {
  const when = field.photo_rule?.when;
  if (!when?.length || !hasAnswer(val)) return false;
  if (field.type === "boolean") return when.includes(isYes(val));
  return Array.isArray(val) ? val.some((v) => when.includes(v)) : when.includes(val);
}

export function proofPhotos(field, taskData) {
  const val = taskData?.[proofKey(field)];
  if (!hasAnswer(val)) return [];
  const label = field.photo_rule?.label?.trim() || `Photo for: ${field.label}`;
  return (Array.isArray(val) ? val : [val]).map((url) => ({ url, label }));
}

// Photos answered for a photo question.
export function fieldPhotos(field, taskData) {
  if (field.type === "photo_list") {
    return (field.shots || []).flatMap((s) => shotPhotos(field, s, taskData).map((url, i, all) => ({
      url, label: all.length > 1 ? `${s.label || field.label} ${i + 1}` : s.label || field.label,
    })));
  }
  const val = taskData?.[field.id];
  if (field.type !== "image" || !hasAnswer(val)) return [];
  return (Array.isArray(val) ? val : [val]).map((url, i, all) => ({ url, label: all.length > 1 ? `${field.label} ${i + 1}` : field.label }));
}

// A question a manager should look at: the answer did not pass, or a required question was left empty.
export function isFlagged(field, taskData) {
  const val = taskData?.[field.id];
  return answerResult(field, val) === "fail" || (!!field.required && !fieldComplete(field, taskData));
}

// Counts for one task: { pass, fail, missing, photos }.
export function taskStatus(task, taskData) {
  const out = { pass: 0, fail: 0, missing: 0, photos: 0 };
  for (const f of task.fields || []) {
    const val = taskData?.[f.id];
    const r = answerResult(f, val);
    if (r) out[r] += 1;
    if (f.required && !fieldComplete(f, taskData)) out.missing += 1;
    out.photos += fieldPhotos(f, taskData).length + proofPhotos(f, taskData).length;
  }
  return out;
}

export function displayAnswer(field, val) {
  if (!hasAnswer(val)) return null;
  if (field.type === "boolean") return isYes(val) ? "Yes" : "No"; // older app versions saved "Yes"/"No" as text
  if (field.type === "date") {
    const d = new Date(val);
    if (!isNaN(d)) return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  if (field.type === "image" || field.type === "photo_list") return null;
  return Array.isArray(val) ? val.join(", ") : String(val);
}
