// "DG set, 15 kVA" / "Indoor AC, Infokool, 2 TR"
export function equipmentLabel(t) {
  const capacity = t.capacity != null ? `${Number(t.capacity)}${t.unit ? ` ${t.unit}` : ""}` : null;
  return [t.category, t.make, capacity].filter(Boolean).join(", ");
}
