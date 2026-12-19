import { Loader2, Trash2 } from "lucide-react";
import { useDeleteJobs } from "@/lib/queries";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

const HAS_WORK = new Set(["submitted", "reviewed"]);

function errorText(err) {
  try {
    const detail = JSON.parse(err.message).detail;
    if (typeof detail === "string") return detail;
  } catch { /* not JSON */ }
  return "Could not delete. Please try again.";
}

/** Asks before deleting one or more jobs, then deletes them. `onDeleted(count)` runs afterwards. */
export default function DeleteJobsDialog({ open, jobs, onClose, onDeleted }) {
  const del = useDeleteJobs();
  if (!open || !jobs?.length) return null;
  const many = jobs.length > 1;
  const withWork = jobs.filter((j) => HAS_WORK.has(j.status)).length;
  const close = () => { if (!del.isPending) { del.reset(); onClose(); } };

  return (
    <Modal open onClose={close}>
      <div className="p-6" role="alertdialog" aria-label={many ? "Delete jobs" : "Delete job"}>
        <h3 className="text-xl font-semibold text-text-primary mb-2">{many ? `Delete ${jobs.length} jobs?` : "Delete this job?"}</h3>
        {!many && <p className="text-lg font-medium text-text-primary mb-2 break-words">{jobs[0].title}</p>}
        <p className="text-lg text-text-secondary">
          {many ? "They" : "It"} will be removed from the portal and from the field app of the {many ? "people" : "person"} assigned.
        </p>
        {withWork > 0 && (
          <p className="mt-3 text-lg text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-[10px] px-3.5 py-2.5">
            {many
              ? `${withWork} of these ${withWork === 1 ? "has" : "have"} survey answers and photos that were already handed in.`
              : "This job has survey answers and photos that were already handed in."}
          </p>
        )}
        <p className="mt-3 text-base text-text-muted">You cannot undo this from the portal. A copy is kept for 30 days in case of a mistake; after that the {many ? "jobs and their" : "job and its"} photos are removed for good.</p>

        {del.isError && <p role="alert" className="mt-3 text-base text-[#DC2626]">{errorText(del.error)}</p>}

        <div className="flex justify-end gap-2.5 mt-6">
          <Button variant="secondary" size="sm" onClick={close} disabled={del.isPending}>Cancel</Button>
          <Button
            variant="destructive" size="sm" className="gap-1.5" disabled={del.isPending}
            onClick={() => del.mutate(jobs.map((j) => j.id), { onSuccess: (res) => { del.reset(); onDeleted?.(res?.deleted ?? jobs.length); } })}
          >
            {del.isPending ? <Loader2 size={14} className="animate-spin" /> : <><Trash2 size={13} /> {many ? `Delete ${jobs.length} jobs` : "Delete job"}</>}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
