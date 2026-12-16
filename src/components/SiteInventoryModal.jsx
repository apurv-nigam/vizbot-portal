import { useState } from "react";
import { ChevronDown, Loader2, Minus, Plus, Trash2 } from "lucide-react";
import { useAssetTypes, useSaveSiteInventory } from "@/lib/queries";
import { equipmentLabel } from "@/components/equipmentLabel";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";

// 16px on phones so iOS does not zoom the page when a field is focused.
const INPUT_TEXT = "!text-[16px] lg:!text-lg";
const TEXTAREA = `w-full rounded-lg border-[1.5px] border-border bg-white px-3.5 py-2.5 text-text-primary placeholder:text-text-disabled outline-none transition-all focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-light)] ${INPUT_TEXT}`;

const quantityOk = (q) => /^\d+$/.test(q.trim()) && Number(q) >= 1;

function errorText(err) {
  try {
    const detail = JSON.parse(err.message).detail;
    if (typeof detail === "string") return detail;
  } catch { /* not JSON */ }
  return "Could not save the inventory. Please try again.";
}

/**
 * Edit which equipment a site has and how many, plus its address and remarks.
 * Equipment is picked from the organization's equipment list (managed in the project's settings).
 */
export default function SiteInventoryModal({ open, onClose, site }) {
  // Remount the form each time it opens so it always starts from the saved values.
  if (!open || !site) return null;
  return <InventoryForm key={site.id} site={site} onClose={onClose} />;
}

function InventoryForm({ site, onClose }) {
  const [rows, setRows] = useState(() => (site.assets || []).map((a) => ({ ...a, id: a.asset_type_id, quantity: String(a.quantity) })));
  const [address, setAddress] = useState(site.address || "");
  const [remarks, setRemarks] = useState(site.remarks || "");
  const [tried, setTried] = useState(false);
  const { data: catalog = [], isLoading } = useAssetTypes();
  const save = useSaveSiteInventory(site.id);

  const setQuantity = (id, value) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, quantity: value } : r)));
  const step = (id, by) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, quantity: String(Math.max(1, (parseInt(r.quantity, 10) || 0) + by)) } : r)));

  const has = new Set(rows.map((r) => r.id));
  const addable = catalog.filter((t) => !has.has(t.id));
  const invalid = rows.some((r) => !quantityOk(r.quantity));

  function handleSubmit(e) {
    e.preventDefault();
    setTried(true);
    if (invalid || save.isPending) return;
    save.mutate({
      items: rows.map((r) => ({ asset_type_id: r.id, quantity: Number(r.quantity) })),
      address: address.trim() || null,
      remarks: remarks.trim() || null,
    }, { onSuccess: onClose });
  }

  return (
    <Modal open onClose={save.isPending ? () => {} : onClose}>
      <form onSubmit={handleSubmit} className="p-5 sm:p-6" aria-label="Edit inventory" noValidate>
        <h3 className="text-2xl font-semibold text-text-primary mb-1">Edit inventory</h3>
        <p className="text-md text-text-secondary mb-5">Equipment installed at {site.name}.</p>

        {rows.length === 0 ? (
          <p className="text-base text-text-muted border border-dashed border-border rounded-[10px] px-4 py-4 mb-3">No equipment yet. Pick the first one below.</p>
        ) : (
          <ul className="mb-3 border border-border rounded-[10px] divide-y divide-border" aria-label="Equipment at this site">
            {rows.map((row) => {
              const label = equipmentLabel(row);
              const bad = tried && !quantityOk(row.quantity);
              return (
                <li key={row.id} aria-label={label} className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 min-w-0 text-md font-medium text-text-primary break-words">{label}</span>
                    <div className={`flex items-center h-[40px] shrink-0 rounded-lg border-[1.5px] bg-white focus-within:border-accent ${bad ? "border-[#DC2626]" : "border-border"}`}>
                      <button type="button" aria-label={`One less ${label}`} onClick={() => step(row.id, -1)} disabled={(parseInt(row.quantity, 10) || 0) <= 1} className="w-9 h-full flex items-center justify-center text-text-secondary hover:text-text-primary disabled:text-text-disabled cursor-pointer disabled:cursor-default"><Minus size={14} /></button>
                      <input aria-label={`Quantity of ${label}`} inputMode="numeric" value={row.quantity} onChange={(e) => setQuantity(row.id, e.target.value)} className={`w-11 h-full text-center font-semibold tabular-nums bg-transparent outline-none text-text-primary ${INPUT_TEXT}`} />
                      <button type="button" aria-label={`One more ${label}`} onClick={() => step(row.id, 1)} className="w-9 h-full flex items-center justify-center text-text-secondary hover:text-text-primary cursor-pointer"><Plus size={14} /></button>
                    </div>
                    <button type="button" aria-label={`Remove ${label}`} title="Remove from this site" onClick={() => setRows((rs) => rs.filter((r) => r.id !== row.id))} className="w-9 h-[40px] shrink-0 flex items-center justify-center rounded-lg text-text-muted hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer transition-colors"><Trash2 size={16} /></button>
                  </div>
                  {bad && <p className="text-base text-[#DC2626] mt-1">Enter a whole number, 1 or more</p>}
                </li>
              );
            })}
          </ul>
        )}

        <div className="mb-5">
          {addable.length > 0 ? (
            <div className="relative">
              <select
                aria-label="Add equipment"
                value=""
                onChange={(e) => { const t = addable.find((x) => x.id === e.target.value); if (t) setRows((rs) => [...rs, { ...t, quantity: "1" }]); }}
                className={`appearance-none w-full h-[42px] pl-3.5 pr-8 rounded-lg border-[1.5px] border-border bg-white text-text-secondary cursor-pointer outline-none focus:border-accent ${INPUT_TEXT}`}
              >
                <option value="">Add equipment…</option>
                {addable.map((t) => <option key={t.id} value={t.id}>{equipmentLabel(t)}</option>)}
              </select>
              <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
            </div>
          ) : !isLoading && (
            <p className="text-base text-text-muted">{catalog.length === 0 ? "No equipment is set up yet." : "This site has everything in the equipment list."}</p>
          )}
          {!isLoading && <p className="text-base text-text-muted mt-1.5">Equipment not in the list? Add it to the equipment list in the project's settings first.</p>}
        </div>

        <div className="space-y-3.5 mb-5">
          <label className="block">
            <span className="block text-base font-semibold text-text-secondary mb-1.5">Address <span className="font-normal text-text-muted">(optional)</span></span>
            <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} className={TEXTAREA} />
          </label>
          <label className="block">
            <span className="block text-base font-semibold text-text-secondary mb-1.5">Remarks <span className="font-normal text-text-muted">(optional)</span></span>
            <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={2} placeholder="e.g. 2 racks held back for the new tenant" className={TEXTAREA} />
          </label>
        </div>

        {save.isError && <p role="alert" className="text-base text-[#DC2626] mb-3">{errorText(save.error)}</p>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button type="submit" size="sm" disabled={save.isPending}>
            {save.isPending ? <Loader2 size={14} className="animate-spin" /> : "Save inventory"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
