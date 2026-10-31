// bestiary/data.js — loading, searching, filtering and sorting the Bestiary.
//
// public/bestiary.json is built by scripts/build-bestiary.mjs from SteelCompendium's
// data-unified (Draw Steel: Monsters). It is ~1.2 MB, so it is fetched on first use
// rather than bundled. Everything below the loader is pure and unit-tested.

let cache = null;

/** Fetch (once) and index the bestiary. Resolves to { entries, groups, glossary, roleAdvancements, byId }. */
export function loadBestiary() {
  if (!cache) {
    const base = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './';
    cache = fetch(`${base}bestiary.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`bestiary.json: ${r.status}`);
        return r.json();
      })
      .then(indexBestiary)
      .catch((e) => { cache = null; throw e; });
  }
  return cache;
}

/** Attach lookup helpers to raw bestiary.json data. Exported for tests. */
export function indexBestiary(data) {
  const byId = new Map(data.entries.map((e) => [e.id, e]));
  return { ...data, byId };
}

// ───────── facets ─────────

export const KIND_LABEL = { monster: 'Monster', retainer: 'Retainer', terrain: 'Dynamic terrain' };
export const ECHELON_LABEL = { 1: '1st (L1–3)', 2: '2nd (L4–6)', 3: '3rd (L7–9)', 4: '4th (L10+)' };
const ORG_ORDER = ['Minion', 'Horde', 'Platoon', 'Elite', 'Leader', 'Solo', 'Retainer'];
const SIZE_ORDER = ['1T', '1S', '1M', '1L', '2', '3', '4', '5'];

/**
 * The filterable dimensions. `values(entry)` returns every value an entry has for the
 * facet (keywords can be several); a facet matches when any of them is selected.
 */
export const FACETS = [
  { key: 'kind', label: 'Type', values: (e) => [e.kind], format: (v) => KIND_LABEL[v] || v, order: Object.keys(KIND_LABEL) },
  { key: 'echelon', label: 'Echelon', values: (e) => [String(e.echelon)], format: (v) => ECHELON_LABEL[v] || v, order: ['1', '2', '3', '4'] },
  { key: 'organization', label: 'Organization', values: (e) => (e.organization ? [e.organization] : []), order: ORG_ORDER, glossary: 'organization' },
  { key: 'role', label: 'Role', values: (e) => (e.role ? [e.role] : []), glossary: 'role' },
  { key: 'size', label: 'Size', values: (e) => (e.size ? [e.size] : []), order: SIZE_ORDER },
  { key: 'keyword', label: 'Keyword', values: (e) => e.keywords || [], glossary: 'keyword' },
  { key: 'group', label: 'Group', values: (e) => [e.group], groupNames: true },
];

const facetByKey = Object.fromEntries(FACETS.map((f) => [f.key, f]));

/** An empty filter state: every facet with nothing selected (= no constraint). */
export function emptyFilters() {
  return Object.fromEntries(FACETS.map((f) => [f.key, []]));
}

export function activeFilterCount(filters) {
  return Object.values(filters || {}).reduce((n, v) => n + (v?.length || 0), 0);
}

/** Toggle one value of one facet; returns a new filter state. */
export function toggleFilter(filters, key, value) {
  const cur = filters[key] || [];
  const next = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
  return { ...filters, [key]: next };
}

// ───────── search + filter ─────────

/** Lowercased text an entry is searched by: name, group, keywords, organization, role. */
export function searchText(entry, groups) {
  const g = groups?.[entry.group]?.name || entry.group;
  return [entry.name, g, entry.organization, entry.role, entry.terrainType, ...(entry.keywords || [])]
    .filter(Boolean).join(' ').toLowerCase();
}

/**
 * Entries matching every search word and every facet with a selection
 * (OR inside a facet, AND across facets).
 */
export function filterEntries(entries, query, filters, groups) {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  const active = Object.entries(filters || {}).filter(([, v]) => v && v.length);
  return entries.filter((e) => {
    for (const [key, selected] of active) {
      const facet = facetByKey[key];
      if (!facet) continue;
      if (!facet.values(e).some((v) => selected.includes(v))) return false;
    }
    if (!words.length) return true;
    const hay = searchText(e, groups);
    return words.every((w) => hay.includes(w));
  });
}

/**
 * Value counts for a facet over the entries that pass every OTHER facet (and the
 * search), so a chip's count says how many results selecting it would add.
 */
export function facetCounts(entries, query, filters, groups, key) {
  const facet = facetByKey[key];
  const pool = filterEntries(entries, query, { ...filters, [key]: [] }, groups);
  const counts = new Map();
  for (const e of pool) for (const v of facet.values(e)) counts.set(v, (counts.get(v) || 0) + 1);
  return counts;
}

/** Every value a facet takes across the whole bestiary, in display order. */
export function facetValues(entries, key, groups) {
  const facet = facetByKey[key];
  const seen = new Set();
  for (const e of entries) for (const v of facet.values(e)) seen.add(v);
  const vals = [...seen];
  if (facet.order) {
    const rank = (v) => { const i = facet.order.indexOf(v); return i < 0 ? facet.order.length : i; };
    return vals.sort((a, b) => rank(a) - rank(b) || String(a).localeCompare(String(b)));
  }
  if (facet.groupNames) {
    const name = (v) => groups?.[v]?.name || v;
    return vals.sort((a, b) => name(a).localeCompare(name(b)));
  }
  return vals.sort((a, b) => String(a).localeCompare(String(b)));
}

/** Chip label for a facet value. */
export function facetLabel(key, value, groups) {
  const facet = facetByKey[key];
  if (facet?.groupNames) return groups?.[value]?.name || value;
  return facet?.format ? facet.format(value) : value;
}

// ───────── sort ─────────

export const SORT_KEYS = ['name', 'level', 'organization', 'role', 'ev', 'group'];

const sortValue = {
  name: (e) => e.name,
  level: (e) => e.level,
  organization: (e) => { const i = ORG_ORDER.indexOf(e.organization); return i < 0 ? ORG_ORDER.length : i; },
  role: (e) => e.role || '~',
  ev: (e) => (e.evNum == null ? -1 : e.evNum),
  group: (e, groups) => groups?.[e.group]?.name || e.group,
};

/** Stable sort by one column; ties fall back to name, then level. */
export function sortEntries(entries, key = 'name', dir = 'asc', groups) {
  const get = sortValue[key] || sortValue.name;
  const sign = dir === 'desc' ? -1 : 1;
  const cmp = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b)));
  return [...entries].sort((a, b) =>
    sign * cmp(get(a, groups), get(b, groups)) || a.name.localeCompare(b.name) || a.level - b.level);
}

// ───────── ability categories ─────────

/** Stat-block sections, in display order. 'malice' holds the group's Malice features. */
export const CATEGORY_ORDER = [
  { key: 'features', label: 'Features', short: 'Features' },
  { key: 'main', label: 'Main Actions', short: 'Main' },
  { key: 'maneuver', label: 'Maneuvers', short: 'Maneuvers' },
  { key: 'triggered', label: 'Triggered Actions', short: 'Triggered' },
  { key: 'other', label: 'Other Abilities', short: 'Other' },
  { key: 'villain', label: 'Villain Actions', short: 'Villain' },
  { key: 'malice', label: 'Malice', short: 'Malice' },
];

/**
 * Which section a stat-block feature belongs in. An ability that costs Malice stays
 * under its action type (its cost tag says Malice); only villain actions are pulled
 * out by cost.
 */
export function abilityCategory(f) {
  if (/^villain action/i.test(f.cost || '')) return 'villain';
  if (!f.ability) return 'features';
  const u = String(f.usage || '').toLowerCase();
  if (u.includes('triggered')) return 'triggered';
  if (u.includes('maneuver')) return 'maneuver';
  if (u.includes('main action')) return 'main';
  return 'other';
}

/**
 * A stat block's features bucketed by category, in CATEGORY_ORDER, empty ones
 * dropped: [{ key, label, features }]. Source order is kept inside a bucket, except
 * the signature ability leads Main Actions.
 */
export function categorizeFeatures(features) {
  const buckets = new Map();
  for (const f of features || []) {
    const k = abilityCategory(f);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(f);
  }
  const main = buckets.get('main');
  if (main) main.sort((a, b) => (b.signature ? 1 : 0) - (a.signature ? 1 : 0));
  return CATEGORY_ORDER.filter((c) => buckets.has(c.key)).map((c) => ({ ...c, features: buckets.get(c.key) }));
}

/** "Level 6 Solo" / "Level 1 Minion Ambusher" / "Level 1 Trap Ambusher". */
export function summaryLine(e) {
  return [`Level ${e.level}`, e.organization || e.terrainType, e.role].filter(Boolean).join(' ');
}
