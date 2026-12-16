import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { useAssetTypes, useCreateAssetType, useDeleteAssetType } from "@/lib/queries";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { equipmentLabel } from "@/components/equipmentLabel";

const INPUT_TEXT = "!text-[16px] lg:!text-lg";
const LABEL = "block text-[13px] font-semibold text-text-secondary mb-1";
const BLANK = { category: "", make: "", capacity: "", unit: "" };

function errorText(err, fallback) {
  try {
    const detail = JSON.parse(err.message).detail;
    if (typeof detail === "string") return detail;
  } catch { /* not JSON */ }
  return fallback;
}

/**
 * The equipment that sites can have (DG sets, rectifiers, racks…). It is one list for the whole
 * organization; a site's inventory is picked from it.
 */
export default function EquipmentListCard({ canManage }) {
  const { data: types = [], isLoading } = useAssetTypes();
  const create = useCreateAssetType();
  const remove = useDeleteAssetType();
  const [form, setForm] = useState(BLANK);
  const set = (key) => (e) => { create.reset(); setForm((f) => ({ ...f, [key]: e.target.value })); };

  const capacity = form.capacity.trim();
  const capacityBad = capacity !== "" && !(Number.isFinite(Number(capacity)) && Number(capacity) >= 0);
  const ready = form.category.trim() && !capacityBad;
  const categories = [...new Set(types.map((t) => t.category))];
  const units = [...new Set(types.map((t) => t.unit).filter(Boolean))];

  function handleAdd(e) {
    e.preventDefault();
    if (!ready || create.isPending) return;
    create.mutate({
      category: form.category.trim(),
      make: form.make.trim() || null,
      capacity: capacity === "" ? null : Number(capacity),
      unit: capacity === "" ? null : form.unit.trim() || null,
    }, { onSuccess: () => setForm(BLANK) });
  }

  return (
    <Card>
      <CardContent className="p-5">
        <h2 className="text-lg font-semibold text-text-primary">Equipment list <span className="text-text-muted font-normal">({types.length})</span></h2>
        <p className="text-base text-text-muted mt-1 mb-4">The equipment that sites can have. You pick from this list when you edit a site's inventory. The list is shared by all projects.</p>

        {isLoading ? (
          <Loader2 size={16} className="animate-spin text-text-muted mb-4" />
        ) : types.length === 0 ? (
          <p className="text-md text-text-muted mb-4">No equipment added yet.</p>
        ) : (
          <ul className="mb-4 border border-border rounded-[10px] divide-y divide-border" aria-label="Equipment">
            {types.map((t) => {
              const label = equipmentLabel(t);
              const inUse = t.site_count > 0;
              return (
                <li key={t.id} className="flex items-center gap-3 pl-3.5 pr-2 min-h-[44px]">
                  <span className="flex-1 min-w-0 py-2 text-md font-medium text-text-primary break-words">{label}</span>
                  <span className="shrink-0 text-base text-text-muted">{inUse ? `${t.site_count} ${t.site_count === 1 ? "site" : "sites"}` : "Not used"}</span>
                  {canManage && (
                    <button
                      type="button" aria-label={`Remove ${label}`}
                      title={inUse ? "In use at sites. Remove it from those sites first." : "Remove"}
                      disabled={inUse || remove.isPending} onClick={() => remove.mutate(t.id)}
                      className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full text-text-muted hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:text-text-muted disabled:hover:bg-transparent"
                    >
                      <X size={14} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {remove.isError && <p role="alert" className="text-base text-[#DC2626] mb-3">{errorText(remove.error, "Could not remove it. Please try again.")}</p>}

        {canManage && (
          <form onSubmit={handleAdd} aria-label="Add equipment" className="grid grid-cols-2 sm:grid-cols-[1.5fr_1.2fr_0.8fr_0.8fr_auto] gap-2 items-end">
            <label className="block col-span-2 sm:col-span-1 min-w-0">
              <span className={LABEL}>Equipment type</span>
              <Input className={INPUT_TEXT} value={form.category} onChange={set("category")} list="equip-categories" placeholder="e.g. DG set" maxLength={100} />
              <datalist id="equip-categories">{categories.map((v) => <option key={v} value={v} />)}</datalist>
            </label>
            <label className="block col-span-2 sm:col-span-1 min-w-0">
              <span className={LABEL}>Make <span className="font-normal text-text-muted">(optional)</span></span>
              <Input className={INPUT_TEXT} value={form.make} onChange={set("make")} placeholder="e.g. Delta" maxLength={100} />
            </label>
            <label className="block min-w-0">
              <span className={LABEL}>Capacity</span>
              <Input className={INPUT_TEXT} inputMode="decimal" value={form.capacity} onChange={set("capacity")} placeholder="e.g. 15" />
            </label>
            <label className="block min-w-0">
              <span className={LABEL}>Unit</span>
              <Input className={INPUT_TEXT} value={form.unit} onChange={set("unit")} list="equip-units" placeholder="e.g. kVA" maxLength={20} />
              <datalist id="equip-units">{units.map((v) => <option key={v} value={v} />)}</datalist>
            </label>
            <Button type="submit" size="sm" className="gap-1.5 h-[42px] col-span-2 sm:col-span-1" disabled={!ready || create.isPending}>
              {create.isPending ? <Loader2 size={14} className="animate-spin" /> : <><Plus size={13} /> Add</>}
            </Button>
          </form>
        )}
        {capacityBad && <p className="text-base text-[#DC2626] mt-1.5">Capacity must be a number, e.g. 15</p>}
        {create.isError && <p role="alert" className="text-base text-[#DC2626] mt-1.5">{errorText(create.error, "Could not add it. Please try again.")}</p>}
        {canManage && types.length > 0 && <p className="text-base text-text-muted mt-3">Equipment that sites have cannot be removed from the list.</p>}
      </CardContent>
    </Card>
  );
}
