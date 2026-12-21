// A group's members as offered when picking a technician: technicians first, then by name.
export function sortPeople(members = []) {
  const order = { surveyor: 0, admin: 1 };
  return members
    .filter((m) => m.user_id)
    .sort((a, b) => (order[a.role] ?? 2) - (order[b.role] ?? 2) || (a.name || a.email || "").localeCompare(b.name || b.email || ""));
}

export const roleLabel = (role) => (role === "surveyor" ? "Technician" : role === "admin" ? "Manager" : role);

// Only people in a site's own circle can look after it (the server checks this too).
// For several sites: the people who are in every one of their circles. null while loading.
export function peopleForSites(sites, circlesById) {
  const ids = [...new Set(sites.map((s) => s.group_id).filter(Boolean))];
  if (ids.length === 0) return [];
  // null while any of the circles is still loading.
  if (ids.some((id) => !circlesById[id])) return null;
  const lists = ids.map((id) => circlesById[id].members || []);
  const inAll = lists[0].filter((m) => lists.every((l) => l.some((x) => x.user_id === m.user_id)));
  return sortPeople(inAll);
}
