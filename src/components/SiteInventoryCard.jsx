import { AirVent, Battery, BatteryCharging, Boxes, Fuel, Package, Pencil, Plus, Server, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";

// An icon per kind of equipment; anything new gets the generic one.
const ICONS = [
  [/dg|generator/i, Fuel],
  [/power system|sps|smps/i, Zap],
  [/rectifier/i, BatteryCharging],
  [/battery cabinet/i, Boxes],
  [/battery/i, Battery],
  [/rack/i, Server],
  [/ac\b|air ?con/i, AirVent],
];
const iconFor = (category) => (ICONS.find(([re]) => re.test(category)) || [null, Package])[1];

// "Delta", "Infokool · 2 TR", "100 Ah"
function assetDetail(a) {
  const capacity = a.capacity != null ? `${Number(a.capacity)}${a.unit ? ` ${a.unit}` : ""}` : null;
  return [a.make, capacity].filter(Boolean).join(" · ");
}

/**
 * The equipment installed at a site: one tile per asset type with how many there are.
 * Pass `onEdit` for people who may change it; they also see the card when it is still empty.
 */
export default function SiteInventoryCard({ assets, remarks, onEdit }) {
  const empty = !assets?.length && !remarks;
  if (empty && !onEdit) return null;
  const units = (assets || []).reduce((n, a) => n + a.quantity, 0);
  return (
    <section aria-label="Inventory" className="mb-6">
      <div className="flex items-baseline gap-2.5 mb-3">
        <h2 className="text-xl font-semibold text-text-primary">Inventory</h2>
        {units > 0 && <p className="text-base text-text-muted">{units} items of {assets.length} types</p>}
        {onEdit && !empty && (
          <Button variant="secondary" size="sm" className="gap-1.5 ml-auto self-center" onClick={onEdit}>
            <Pencil size={13} /> Edit inventory
          </Button>
        )}
      </div>
      {empty && (
        <div className="bg-white border border-dashed border-border rounded-[12px] px-4 py-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-base text-text-secondary">No equipment is recorded for this site yet.</p>
          <Button size="sm" className="gap-1.5" onClick={onEdit}><Plus size={13} /> Add inventory</Button>
        </div>
      )}
      {assets?.length > 0 && (
        <ul className="grid grid-cols-2 @md:grid-cols-3 @2xl:grid-cols-4 gap-2.5">
          {assets.map((a, i) => {
            const Icon = iconFor(a.category);
            return (
              <li key={i} className="bg-white border border-border rounded-[12px] px-3.5 py-3 flex items-start gap-3">
                <span className="w-9 h-9 rounded-[9px] bg-canvas text-text-secondary flex items-center justify-center shrink-0"><Icon size={17} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-snug text-text-secondary break-words">{a.category}</p>
                  <p className="mt-0.5 flex items-baseline gap-2">
                    <span className="text-[22px] leading-none font-bold tracking-[-0.5px] text-text-primary tabular-nums">{a.quantity}</span>
                    {assetDetail(a) && <span className="text-[13px] font-medium text-text-primary break-words">{assetDetail(a)}</span>}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {remarks && (
        <p className="mt-2.5 bg-white border border-border rounded-[12px] px-4 py-3 text-base text-text-primary leading-relaxed">
          <span className="font-semibold">Remarks: </span>{remarks}
        </p>
      )}
    </section>
  );
}
