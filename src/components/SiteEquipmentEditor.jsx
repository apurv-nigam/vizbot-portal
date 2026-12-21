import { ChevronDown, Minus, Plus, Trash2 } from "lucide-react";
import { useAssetTypes } from "@/lib/queries";
import { equipmentLabel } from "@/components/equipmentLabel";
import { quantityOk } from "@/components/siteEquipment";

// 16px on phones so iOS does not zoom the page when a field is focused.
const INPUT_TEXT = "!text-[16px] lg:!text-lg";

/**
 * Which equipment a site has and how many. Equipment is picked from the
 * organization's equipment list (managed in the project's settings).
 */
export default function SiteEquipmentEditor({ rows, setRows, tried }) {
  const { data: catalog = [], isLoading } = useAssetTypes();

  const setQuantity = (id, value) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, quantity: value } : r)));
  const step = (id, by) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, quantity: String(Math.max(1, (parseInt(r.quantity, 10) || 0) + by)) } : r)));

  const has = new Set(rows.map((r) => r.id));
  const addable = catalog.filter((t) => !has.has(t.id));

  return (
    <div>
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
  );
}
