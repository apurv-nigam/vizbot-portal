import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { useUpdateGroup } from "@/lib/queries";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** The operator companies (OPCOs) that can be present on this project's sites. */
export default function OpcoListCard({ project, canManage }) {
  const [name, setName] = useState("");
  const updateGroup = useUpdateGroup(project.id);
  const opcos = project.opcos || [];
  const cleaned = name.trim().replace(/\s+/g, " ");
  const duplicate = opcos.some((o) => o.toLowerCase() === cleaned.toLowerCase());

  function save(next, after) {
    updateGroup.mutate({ opcos: next }, { onSuccess: after });
  }

  function handleAdd(e) {
    e.preventDefault();
    if (!cleaned || duplicate || updateGroup.isPending) return;
    save([...opcos, cleaned], () => setName(""));
  }

  return (
    <Card>
      <CardContent className="p-5">
        <h2 className="text-lg font-semibold text-text-primary">Operators (OPCOs) <span className="text-text-muted font-normal">({opcos.length})</span></h2>
        <p className="text-base text-text-muted mt-1 mb-4">The operator companies that can be present on this project's sites. You pick from this list when you add or edit a site.</p>

        {opcos.length === 0 ? (
          <p className="text-md text-text-muted mb-4">No operators added yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2 mb-4" aria-label="Operators">
            {opcos.map((o) => (
              <li key={o} className="inline-flex items-center gap-1 h-[30px] pl-3 pr-1 rounded-full bg-canvas border border-border text-md font-medium text-text-primary">
                {o}
                {canManage && (
                  <button type="button" aria-label={`Remove ${o}`} disabled={updateGroup.isPending} onClick={() => save(opcos.filter((x) => x !== o))} className="w-6 h-6 flex items-center justify-center rounded-full text-text-muted hover:text-[#DC2626] hover:bg-white cursor-pointer disabled:opacity-50">
                    <X size={12} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {canManage && (
          <form onSubmit={handleAdd} className="flex gap-2">
            <Input className="!text-[16px] lg:!text-lg" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Airtel" aria-label="Operator name" maxLength={60} />
            <Button type="submit" size="sm" className="gap-1.5 shrink-0 h-[42px]" disabled={!cleaned || duplicate || updateGroup.isPending}>
              {updateGroup.isPending ? <Loader2 size={14} className="animate-spin" /> : <><Plus size={13} /> Add</>}
            </Button>
          </form>
        )}
        {duplicate && <p className="text-base text-[#DC2626] mt-1.5">This operator is already in the list.</p>}
        {updateGroup.isError && <p role="alert" className="text-base text-[#DC2626] mt-1.5">Could not save the list. Please try again.</p>}
        {canManage && opcos.length > 0 && <p className="text-base text-text-muted mt-3">Removing an operator here does not remove it from sites that already have it.</p>}
      </CardContent>
    </Card>
  );
}
