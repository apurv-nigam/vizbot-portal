// Helpers for a site's equipment list, shared by the editor and the site form.

export const quantityOk = (q) => /^\d+$/.test(String(q).trim()) && Number(q) >= 1;

/** The rows the editor works on, from a site's saved equipment. */
export const equipmentRows = (site) => (site?.assets || []).map((a) => ({ ...a, id: a.asset_type_id, quantity: String(a.quantity) }));

/** What the server is sent, and what is compared to tell whether anything changed. */
export const equipmentItems = (rows) => rows.map((r) => ({ asset_type_id: r.id, quantity: Number(r.quantity) }));
