import { useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { useCreateSite, useUpdateSite } from "@/lib/queries";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// 16px on phones so iOS does not zoom the page when a field is focused.
const INPUT_TEXT = "!text-[16px] lg:!text-lg";

function distinct(sites, key) {
  return [...new Set(sites.map((s) => s[key]).filter(Boolean))].sort();
}

function Field({ label, optional, error, children }) {
  return (
    <label className="block">
      <span className="block text-base font-semibold text-text-secondary mb-1.5">
        {label}
        {optional && <span className="font-normal text-text-muted"> (optional)</span>}
      </span>
      {children}
      {error && <span className="block text-base text-[#DC2626] mt-1">{error}</span>}
    </label>
  );
}

// Reads "28.6139, 77.2090" as copied from Google Maps (a space instead of the comma also works).
function parseLocation(text) {
  const cleaned = text.trim().replace(/^\(|\)$/g, "");
  if (cleaned === "") return { latitude: null, longitude: null };
  const parts = cleaned.split(/\s*,\s*|\s+/);
  const [latitude, longitude] = parts.map(Number);
  if (parts.length !== 2 || parts.some((p) => p === "") || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return { error: "Enter latitude and longitude separated by a comma, e.g. 28.6139, 77.2090" };
  }
  if (Math.abs(latitude) > 90) return { error: "Latitude (the first number) must be between -90 and 90" };
  if (Math.abs(longitude) > 180) return { error: "Longitude (the second number) must be between -180 and 180" };
  return { latitude, longitude };
}

function errorText(err) {
  try {
    const detail = JSON.parse(err.message).detail;
    if (typeof detail === "string") return detail;
  } catch { /* not JSON */ }
  return "Could not save the site. Please try again.";
}

/**
 * Add a site to a group, or edit an existing site.
 * - Edit: pass `site`.
 * - Add: pass `groups` (the groups a site can go into) and optionally `groupId` to preselect one.
 * `sites` (existing sites) is used for suggestions and to catch a repeated site code.
 * `opcos` is the project's list of operator companies; the site's operators are picked from it
 * and stored in the site's metadata as `opcos`.
 */
export default function SiteFormModal({ open, onClose, site, groups = [], groupId = "", sites = [], opcos = [], onSaved }) {
  // Remount the form each time it opens so it always starts from the current values.
  if (!open) return null;
  return <SiteForm key={site?.id || "new"} onClose={onClose} site={site} groups={groups} groupId={groupId} sites={sites} opcos={opcos} onSaved={onSaved} />;
}

function SiteForm({ onClose, site, groups, groupId, sites, opcos, onSaved }) {
  const editing = !!site;
  const [form, setForm] = useState({
    name: site?.name || "",
    code: site?.code || "",
    site_type: site?.site_type || "",
    state: site?.state || "",
    district: site?.district || "",
    location: site?.latitude != null && site?.longitude != null ? `${site.latitude}, ${site.longitude}` : "",
  });
  const [chosenGroup, setChosenGroup] = useState(groupId || (groups.length === 1 ? groups[0].id : ""));
  const [tried, setTried] = useState(false);
  const [siteOpcos, setSiteOpcos] = useState(Array.isArray(site?.metadata?.opcos) ? site.metadata.opcos : []);
  // Also offer operators the site already has but that were later removed from the project list.
  const opcoChoices = [...opcos, ...siteOpcos.filter((o) => !opcos.includes(o))];
  const toggleOpco = (o) => setSiteOpcos((cur) => (cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o]));

  const createSite = useCreateSite(chosenGroup);
  const updateSite = useUpdateSite(site?.id);
  const mutation = editing ? updateSite : createSite;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const location = parseLocation(form.location);
  const code = form.code.trim();
  const errors = {
    name: form.name.trim() ? null : "Enter the site name",
    group: editing || chosenGroup ? null : "Choose a group",
    code: code && sites.some((s) => s.id !== site?.id && (s.code || "").toLowerCase() === code.toLowerCase())
      ? "Another site already has this code" : null,
    location: location.error || null,
  };
  const invalid = Object.values(errors).some(Boolean);
  const show = (key) => (tried ? errors[key] : null);

  function handleSubmit(e) {
    e.preventDefault();
    setTried(true);
    if (invalid || mutation.isPending) return;
    const body = {
      name: form.name.trim(),
      code: code || null,
      site_type: form.site_type.trim() || null,
      state: form.state.trim() || null,
      district: form.district.trim() || null,
      latitude: location.latitude,
      longitude: location.longitude,
      metadata: { ...(site?.metadata || {}), opcos: opcoChoices.filter((o) => siteOpcos.includes(o)) },
    };
    mutation.mutate(body, { onSuccess: (saved) => { onSaved?.(saved); onClose(); } });
  }

  const lockedGroup = !editing && groupId ? groups.find((g) => g.id === groupId) : null;

  return (
    <Modal open onClose={mutation.isPending ? () => {} : onClose}>
      <form onSubmit={handleSubmit} className="p-6" aria-label={editing ? "Edit site" : "Add site"} noValidate>
        <h3 className="text-2xl font-semibold text-text-primary mb-1">{editing ? "Edit site" : "Add site"}</h3>
        <p className="text-md text-text-secondary mb-5">
          {editing ? "Change the details of this site." : lockedGroup ? `The site will be added to ${lockedGroup.name}.` : "Add a new site to a group in this project."}
        </p>

        <div className="space-y-3.5 mb-5">
          <Field label="Site name" error={show("name")}>
            <Input className={INPUT_TEXT} value={form.name} onChange={set("name")} placeholder="e.g. Meerut Bypass Tower" autoFocus />
          </Field>

          {!editing && !lockedGroup && (
            <Field label="Group" error={show("group")}>
              <div className="relative">
                <select value={chosenGroup} onChange={(e) => setChosenGroup(e.target.value)} className={`appearance-none w-full h-[42px] pl-3.5 pr-8 rounded-lg border-[1.5px] border-border bg-white cursor-pointer outline-none focus:border-accent ${INPUT_TEXT}`}>
                  <option value="">Choose a group</option>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
                <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
              </div>
            </Field>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Site code" optional error={show("code")}>
              <Input className={`font-mono ${INPUT_TEXT}`} value={form.code} onChange={set("code")} placeholder="e.g. UPW-0142" />
            </Field>
            <Field label="Site type" optional>
              <Input className={INPUT_TEXT} value={form.site_type} onChange={set("site_type")} list="site-form-types" placeholder="e.g. Outdoor (OD)" />
              <datalist id="site-form-types">{distinct(sites, "site_type").map((v) => <option key={v} value={v} />)}</datalist>
            </Field>
            <Field label="State" optional>
              <Input className={INPUT_TEXT} value={form.state} onChange={set("state")} list="site-form-states" />
              <datalist id="site-form-states">{distinct(sites, "state").map((v) => <option key={v} value={v} />)}</datalist>
            </Field>
            <Field label="District" optional>
              <Input className={INPUT_TEXT} value={form.district} onChange={set("district")} list="site-form-districts" />
              <datalist id="site-form-districts">{distinct(sites, "district").map((v) => <option key={v} value={v} />)}</datalist>
            </Field>
          </div>

          <Field label="Location (latitude, longitude)" optional error={show("location")}>
            <Input className={INPUT_TEXT} value={form.location} onChange={set("location")} placeholder="e.g. 28.6139, 77.2090" />
            {!show("location") && <span className="block text-base text-text-muted mt-1">Paste it as copied from Google Maps.</span>}
          </Field>

          <div role="group" aria-label="Operators at this site">
            <span className="block text-base font-semibold text-text-secondary mb-1.5">
              Operators (OPCOs) at this site<span className="font-normal text-text-muted"> (optional)</span>
            </span>
            {opcoChoices.length === 0 ? (
              <p className="text-base text-text-muted">No operators are set up for this project yet. Add them in the project's settings first.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {opcoChoices.map((o) => {
                  const on = siteOpcos.includes(o);
                  return (
                    <button key={o} type="button" aria-pressed={on} onClick={() => toggleOpco(o)} className={`inline-flex items-center gap-1.5 h-[36px] px-3.5 rounded-full border-[1.5px] text-md font-medium cursor-pointer transition-colors ${on ? "border-accent bg-accent-light text-accent-text" : "border-border bg-white text-text-secondary hover:bg-canvas"}`}>
                      {on && <Check size={13} />}{o}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {mutation.isError && <p role="alert" className="text-base text-[#DC2626] mb-3">{errorText(mutation.error)}</p>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
          <Button type="submit" size="sm" disabled={mutation.isPending}>
            {mutation.isPending ? <Loader2 size={14} className="animate-spin" /> : editing ? "Save changes" : "Add site"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
