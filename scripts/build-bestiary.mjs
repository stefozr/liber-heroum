// Build the Bestiary: public/bestiary.json + public/assets/bestiary/**.
//
// Data: SteelCompendium/data-unified, en/books/monsters/json (stat blocks, Malice
// featureblocks, group lore, retainers, dynamic terrain, rules glossary).
// Art:  the Draw Steel: Monsters Foundry module's assets/art folder, resized with sharp.
//
// Usage: node scripts/build-bestiary.mjs [ref] [--local <dir>] [--art <dir>] [--no-art]
//   ref      data-unified commit/tag to fetch (default: PINNED_REF below)
//   --local  read an already-downloaded checkout instead (the dir that contains en/)
//   --art    the module's assets/art folder (default: DEFAULT_ART)
//   --no-art keep the art already in public/assets/bestiary; only rebuild the JSON
// Optional: set GITHUB_TOKEN to authenticate the single tree-listing API call.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deLink, norm } from './unified-index.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'SteelCompendium/data-unified';
const PINNED_REF = 'bdb12093b1d07bf8674453796eac907a09dd7dd3';
const BASE = 'en/books/monsters/json/';
const DEFAULT_ART = 'D:/FoundryVTT/Data/modules/draw-steel-monsters/assets/art';
const OUT_JSON = join(ROOT, 'public', 'bestiary.json');
const OUT_ART = join(ROOT, 'public', 'assets', 'bestiary');
const ART_URL = 'assets/bestiary';
const ART_MAX = 640;      // longest side, px — stat-block header and list thumbnails
const ART_QUALITY = 74;
const ART_LG = 1400;      // the click-to-enlarge view, written under lg/
const ART_LG_QUALITY = 80;

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const LOCAL = flag('--local');
const ART_SRC = flag('--art') || DEFAULT_ART;
const NO_ART = args.includes('--no-art');
const REF = args.find((a, i) => !a.startsWith('--') && !['--local', '--art'].includes(args[i - 1])) || PINNED_REF;

// ───────────────────────── fetch ─────────────────────────

/** Map of path (relative to BASE) → parsed JSON. */
async function loadFiles() {
  const files = new Map();
  if (LOCAL) {
    const root = join(LOCAL, ...BASE.split('/'));
    const walk = (d) => {
      for (const e of readdirSync(d)) {
        const p = join(d, e);
        if (statSync(p).isDirectory()) walk(p);
        else if (e.endsWith('.json')) files.set(relative(root, p).split(sep).join('/'), JSON.parse(readFileSync(p, 'utf8')));
      }
    };
    walk(root);
    return files;
  }
  const headers = { 'User-Agent': 'liber-heroum-bestiary' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  console.log(`Listing ${REPO}@${REF} ...`);
  const res = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${REF}?recursive=1`, { headers });
  if (!res.ok) throw new Error(`tree API: ${res.status} ${await res.text()}`);
  const tree = await res.json();
  if (tree.truncated) throw new Error('tree listing truncated');
  const paths = tree.tree.filter((n) => n.type === 'blob' && n.path.startsWith(BASE) && n.path.endsWith('.json')).map((n) => n.path);
  console.log(`${paths.length} files to fetch`);
  let next = 0;
  const worker = async () => {
    while (next < paths.length) {
      const p = paths[next++];
      for (let attempt = 0; ; attempt++) {
        try {
          const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${REF}/${encodeURI(p)}`, { headers: { 'User-Agent': headers['User-Agent'] } });
          if (!r.ok) throw new Error(`${r.status}`);
          files.set(p.slice(BASE.length), await r.json());
          break;
        } catch (e) {
          if (attempt >= 3) throw new Error(`${p}: ${e.message}`);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 16 }, worker));
  return files;
}

// ───────────────────────── transform ─────────────────────────

const clean = (s) => (s == null ? '' : deLink(s));
const cleanOrNull = (s) => (s == null || s === '' ? undefined : deLink(s));
const titleCase = (s) => String(s || '').replace(/\b\w/g, (c) => c.toUpperCase());
const ordinal = (n) => ['', '1st', '2nd', '3rd', '4th'][n] || `${n}th`;

/** Draw Steel echelons by level: 1–3, 4–6, 7–9, 10+. Level 0 counts as the 1st. */
const echelonOf = (level) => (level >= 10 ? 4 : level >= 7 ? 3 : level >= 4 ? 2 : 1);

/** "3 for 4 minions" → 3; "156" → 156; "-" → null. For sorting/filtering only. */
const evNumber = (ev) => { const m = String(ev ?? '').match(/\d+/); return m ? Number(m[0]) : null; };

/** Usage strings come in mixed case ("Main action" / "Main Action"); "-" means none. */
function usageLabel(u) {
  if (!u || u === '-') return undefined;
  return u.charAt(0).toUpperCase() + u.slice(1).toLowerCase();
}

/** "Power Roll + 2" → "+ 2"; "Power Roll + highest characteristic" → "+ highest characteristic". */
function rollLabel(roll) {
  const m = String(roll || '').match(/power roll\s*(.*)$/i);
  return m ? m[1].trim() : clean(roll);
}

/**
 * One effect step, kept in source order so multi-part abilities read as printed:
 *   { label?, cost?, text?, roll?, tiers?: [t1, t2, t3] }
 */
function convertEffect(e) {
  const out = {};
  if (e.name) out.label = e.name;
  if (e.cost) out.cost = clean(e.cost);
  if (e.effect) out.text = clean(e.effect);
  if (e.tier1 != null || e.tier2 != null || e.tier3 != null) {
    out.tiers = [clean(e.tier1), clean(e.tier2), clean(e.tier3)];
    out.roll = e.roll ? rollLabel(e.roll) : '';
  }
  return out;
}

/** Stat-block feature, Malice feature or retainer advancement → one renderable shape. */
function convertFeature(f) {
  const isAbility = f.feature_type ? f.feature_type === 'ability' : !!(f.usage || f.distance || f.power_roll || f.keywords);
  const out = {
    name: f.name,
    icon: f.icon || undefined,
    ability: isAbility || undefined,
    signature: f.ability_type === 'Signature Ability' || undefined,
    usage: usageLabel(f.usage),
    cost: cleanOrNull(f.cost),
    keywords: f.keywords?.length ? f.keywords : undefined,
    distance: cleanOrNull(f.distance),
    target: cleanOrNull(f.target),
    trigger: cleanOrNull(f.trigger),
    level: f.level ?? undefined,
    effects: (f.effects || []).map(convertEffect).filter((e) => Object.keys(e).length),
  };
  if (!out.effects.length && f.body) out.effects = [{ text: clean(f.body) }];
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

function convertStatblock(sb, { id, group, kind }) {
  const level = Number(sb.level) || 0;
  const join2 = (arr) => (arr?.length ? arr.map(clean).join(', ') : undefined);
  const e = {
    id, kind, group,
    name: sb.name,
    level,
    echelon: echelonOf(level),
    ev: sb.ev && sb.ev !== '-' ? String(sb.ev) : undefined,
    evNum: evNumber(sb.ev && sb.ev !== '-' ? sb.ev : null) ?? undefined,
    organization: sb.organization || undefined,
    role: sb.role || undefined,
    keywords: sb.keywords || [],
    size: String(sb.size ?? ''),
    speed: sb.speed,
    movement: sb.movement || undefined,
    stamina: String(sb.stamina ?? ''),
    stability: sb.stability,
    freeStrike: sb.free_strike,
    characteristics: [sb.might, sb.agility, sb.reason, sb.intuition, sb.presence].map((n) => Number(n) || 0),
    immunity: join2(sb.immunities),
    weakness: join2(sb.weaknesses),
    withCaptain: cleanOrNull(sb.with_captain),
    features: (sb.features || []).map(convertFeature),
  };
  for (const k of Object.keys(e)) if (e[k] === undefined) delete e[k];
  return e;
}

function convertTerrain(t, { id, category }) {
  const stats = {};
  for (const s of t.stats || []) stats[s.name] = clean(s.value);
  const level = Number(t.level) || 0;
  const { EV, Stamina, Size, ...rest } = stats;
  const e = {
    id, kind: 'terrain', group: `terrain-${category}`,
    name: t.name,
    level,
    echelon: echelonOf(level),
    ev: EV,
    evNum: evNumber(EV) ?? undefined,
    role: t.role || undefined,
    terrainType: t.terrain_type || undefined,
    keywords: t.terrain_type ? [t.terrain_type] : [],
    size: Size,
    stamina: Stamina,
    extraStats: Object.keys(rest).length ? Object.entries(rest).map(([name, value]) => ({ name, value })) : undefined,
    flavor: cleanOrNull(t.flavor),
    features: (t.features || []).map(convertFeature),
  };
  for (const k of Object.keys(e)) if (e[k] === undefined) delete e[k];
  return e;
}

/**
 * Group lore keeps its markdown headings and tables (the bestiary renders those);
 * only scc links and pipeline comments are stripped.
 */
const loreText = (s) => String(s || '')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/[ \t]+$/gm, '')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

function build(files) {
  const entries = [];
  const groups = {};
  const seenIds = new Map();
  const uniqueId = (slug, suffix) => {
    const id = seenIds.has(slug) && suffix ? `${slug}-${suffix}` : slug;
    if (seenIds.has(id)) throw new Error(`duplicate id ${id}`);
    seenIds.set(id, true);
    return id;
  };

  // Groups with lore.
  for (const [p, j] of files) {
    const m = p.match(/^monster\/group\/([^/]+)\.json$/);
    if (!m) continue;
    groups[m[1]] = { name: j.name, lore: loreText(j.content), malice: [] };
  }
  const chapter = (name) => files.get(`chapter/${name}.json`);
  groups.retainer = { name: 'Retainers', lore: loreText(chapter('retainers')?.content), malice: [] };
  groups.noncombatant = { name: 'Noncombatants', lore: '', malice: [] };

  // Stat blocks. Sorted so rival echelon variants get stable, ordered ids.
  const sbPaths = [...files.keys()].filter((p) => /^monster\/.+\/statblock\/[^/]+\.json$/.test(p)).sort();
  for (const p of sbPaths) {
    const parts = p.split('/');
    const group = parts[1];
    const slug = basename(p, '.json');
    const echelonDir = parts.find((x) => /^\d(st|nd|rd|th)-echelon$/.test(x));
    const sb = files.get(p);
    const kind = group === 'retainer' ? 'retainer' : 'monster';
    const id = uniqueId(slug, echelonDir ? `e${echelonDir[0]}` : `l${sb.level}`);
    entries.push(convertStatblock(sb, { id, group, kind }));
    if (!groups[group]) groups[group] = { name: titleCase(group.replace(/-/g, ' ')), lore: '', malice: [] };
  }

  // Retainer advancement abilities, joined onto the retainer they belong to.
  for (const [p, j] of files) {
    const m = p.match(/^monster\/retainer\/advancement-features\/([^/]+)\.json$/);
    if (!m) continue;
    const e = entries.find((x) => x.kind === 'retainer' && x.id === m[1]);
    if (!e) { console.warn(`  advancement with no retainer: ${m[1]}`); continue; }
    e.advancements = (j.features || []).map(convertFeature);
  }
  // Role advancements (shared by every retainer of a role).
  const roleAdvancements = {};
  for (const [p, j] of files) {
    const m = p.match(/^monster\/retainer\/role-advancement\/([^/]+)\.json$/);
    if (m) roleAdvancements[titleCase(m[1])] = (j.features || []).map(convertFeature);
  }

  // Malice and other group-wide featureblocks (e.g. Ajax's Tactical Stance).
  // Demons and rivals keep one per echelon under <n>-echelon/ or a level-N name.
  for (const p of [...files.keys()].sort()) {
    if (!p.startsWith('monster/') || p.includes('/statblock/') || p.startsWith('monster/group/') || p.startsWith('monster/retainer/')) continue;
    const j = files.get(p);
    if (j.type !== 'featureblock') continue;
    const group = p.split('/')[1];
    if (!groups[group]) continue;
    const lvl = (j.name.match(/level (\d+)/i) || [])[1];
    groups[group].malice.push({
      // "Undead Malice (Level 4+ Malice Features)" → "Undead Malice"; the level is kept separately.
      name: j.name.replace(/\s*\([^)]*\)\s*$/, '').trim() || j.name,
      kind: j.kind,
      level: lvl ? Number(lvl) : undefined,
      flavor: cleanOrNull(j.flavor),
      features: (j.features || []).map(convertFeature),
    });
  }

  // Dynamic terrain.
  for (const p of [...files.keys()].sort()) {
    const m = p.match(/^dynamic-terrain\/([^/]+)\/([^/]+)\.json$/);
    if (!m) continue;
    const [, category, slug] = m;
    const gid = `terrain-${category}`;
    if (!groups[gid]) groups[gid] = { name: titleCase(category.replace(/-/g, ' ')), lore: '', malice: [], terrain: true };
    entries.push(convertTerrain(files.get(p), { id: uniqueId(slug, 'terrain'), category }));
  }
  const dt = chapter('dynamic-terrain');
  if (dt) groups['terrain-environmental-hazards'].lore = loreText(dt.content);

  // Glossary for the filter chips' tooltips.
  const glossary = { role: {}, organization: {}, keyword: {} };
  for (const [p, j] of files) {
    const m = p.match(/^rule\/(role|organization|keyword)\/[^/]+\.json$/);
    if (m) glossary[m[1]][j.name] = deLink(j.content).split('\n\n')[0];
  }

  for (const g of Object.values(groups)) {
    if (!g.malice.length) delete g.malice;
    if (!g.lore) delete g.lore;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name) || a.level - b.level);
  return { entries, groups, glossary, roleAdvancements };
}

// ───────────────────────── art ─────────────────────────

/** data-unified group → the module's art folder, where the names differ. */
const GROUP_ART_DIR = {
  'ajax-the-invincible': 'ajax',
  'count-rhodar-von-glauer': 'undead',
  'kingfissure-worm': 'kingfissure',
  lich: 'undead',
  'lord-syuul': 'voiceless_talker',
  'xorannox-the-tyract': 'overmind',
};

/** Entry id → art file (relative to the art folder) where the names don't line up. */
const ART_ALIASES = {
  'ajax-the-invincible': 'ajax/ajax-the-invincible.webp',
  'crucible-dragon': 'dragon/crucible.webp',
  'gloom-dragon': 'dragon/gloom.webp',
  'meteor-dragon': 'dragon/meteor.webp',
  'omen-dragon': 'dragon/omen.webp',
  'thorn-dragon': 'dragon/thorn.webp',
  'kingfissure-worm': 'kingfissure/worm.webp',
  'xorannox-the-tyract': 'overmind/xorannox.webp',
  'lord-syuul': 'voiceless_talker/lord-syuul.webp',
  'lich': 'undead/lich.webp',
  'count-rhodar-von-glauer': 'undead/count-rhodar-von-glauer.webp',
  // Spelling differences between the book data and the module's file names.
  aurumvas: 'demon/arumvas.webp',
  tormenauk: 'demon/tormanauk.webp',
  'human-apprentice-mage': 'human/human-apprentice.webp',
  'dwarf-marauder': 'dwarf/dwarf-marauder-lord.webp',
  // One illustration shared by several stat blocks.
  'goblin-spinecleaver': 'goblin/goblin-spinecleaver-sniper-skitterling.webp',
  'goblin-sniper': 'goblin/goblin-spinecleaver-sniper-skitterling.webp',
  skitterling: 'goblin/goblin-spinecleaver-sniper-skitterling.webp',
  'rival-shadow': 'human/rival-shadow.webp',
  'wyvern-lurker': 'wyvern/wyvern.webp',
  'wyvern-predator': 'wyvern/wyvern.webp',
  zombie: 'undead/zombies.webp',
  'rotting-zombie': 'undead/zombies.webp',
  'giant-zombie': 'undead/zombies.webp',
  'giant-shambler-zombie': 'undead/zombies.webp',
  'fleshflayed-shambler-zombie': 'undead/zombies.webp',
};

function listArt(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p);
      else if (e.endsWith('.webp')) out.push(relative(dir, p).split(sep).join('/'));
    }
  };
  walk(dir);
  return out;
}

/** Pick art for every entry; returns Map(entryId → { src, kind }). */
function resolveArt(entries, artFiles) {
  const bySlug = new Map();
  for (const f of artFiles) {
    const slug = basename(f, '.webp');
    if (!bySlug.has(slug)) bySlug.set(slug, []);
    bySlug.get(slug).push(f);
  }
  const has = new Set(artFiles);
  const picks = new Map();
  for (const e of entries) {
    const dir = e.kind === 'terrain' ? 'object' : GROUP_ART_DIR[e.group] || e.group.replace(/-/g, '_');
    const slug = e.id.replace(/-(e\d|l\d+|terrain)$/, '');
    const tries = [
      ART_ALIASES[e.id] || ART_ALIASES[slug],
      `${dir}/${slug}.webp`,
      // "war-dog-aerocite" → war_dog/aerocite.webp; "goblin-assassin" stays as is.
      slug.startsWith(`${e.group}-`) ? `${dir}/${slug.slice(e.group.length + 1)}.webp` : null,
    ].filter(Boolean);
    let src = tries.find((t) => has.has(t));
    let kind = 'portrait';
    if (!src && bySlug.get(slug)?.length === 1) src = bySlug.get(slug)[0];
    if (!src && e.kind !== 'terrain' && has.has(`${dir}/splash.webp`)) { src = `${dir}/splash.webp`; kind = 'group'; }
    if (src) picks.set(e.id, { src, kind });
  }
  return picks;
}

async function writeArt(picks) {
  const { default: sharp } = await import('sharp');
  if (existsSync(OUT_ART)) rmSync(OUT_ART, { recursive: true });
  const unique = [...new Set([...picks.values()].map((p) => p.src))];
  let bytes = 0;
  let bytesLg = 0;
  const write = async (src, dest, max, quality) => {
    mkdirSync(dirname(dest), { recursive: true });
    const info = await sharp(join(ART_SRC, src))
      .resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toFile(dest);
    return info.size;
  };
  for (const src of unique) {
    bytes += await write(src, join(OUT_ART, ...src.split('/')), ART_MAX, ART_QUALITY);
    bytesLg += await write(src, join(OUT_ART, 'lg', ...src.split('/')), ART_LG, ART_LG_QUALITY);
  }
  const mb = (n) => (n / 1024 / 1024).toFixed(1);
  console.log(`art: ${unique.length} files, ${mb(bytes)} MB + ${mb(bytesLg)} MB large → ${relative(ROOT, OUT_ART)}`);
}

// ───────────────────────── main ─────────────────────────

async function main() {
  const files = await loadFiles();
  const data = build(files);

  if (NO_ART) {
    // Reuse whatever art is already on disk.
    if (existsSync(OUT_ART)) {
      const onDisk = new Set(listArt(OUT_ART));
      const artFiles = existsSync(ART_SRC) ? listArt(ART_SRC) : [...onDisk];
      for (const [id, pick] of resolveArt(data.entries, artFiles)) {
        if (!onDisk.has(pick.src)) continue;
        const e = data.entries.find((x) => x.id === id);
        e.art = `${ART_URL}/${pick.src}`;
        if (onDisk.has(`lg/${pick.src}`)) e.artLarge = `${ART_URL}/lg/${pick.src}`;
        if (pick.kind === 'group') e.artIsGroup = true;
      }
    }
  } else {
    if (!existsSync(ART_SRC)) throw new Error(`art folder not found: ${ART_SRC} (pass --art <dir> or --no-art)`);
    const artFiles = listArt(ART_SRC);
    const picks = resolveArt(data.entries, artFiles);
    for (const e of data.entries) {
      const pick = picks.get(e.id);
      if (!pick) continue;
      e.art = `${ART_URL}/${pick.src}`;
      e.artLarge = `${ART_URL}/lg/${pick.src}`;
      if (pick.kind === 'group') e.artIsGroup = true;
    }
    await writeArt(picks);
    const used = new Set([...picks.values()].map((p) => p.src));
    const unusedArt = artFiles.filter((f) => !used.has(f));
    const portraits = [...picks.values()].filter((p) => p.kind === 'portrait').length;
    console.log(`art: ${portraits} portraits, ${picks.size - portraits} group splashes, ${data.entries.length - picks.size} without art`);
    if (unusedArt.length) console.log(`art files not used (${unusedArt.length}): ${unusedArt.join(' ')}`);
  }

  const out = {
    source: { repo: REPO, ref: LOCAL ? `local:${basename(LOCAL)}` : REF, path: BASE },
    ...data,
  };
  writeFileSync(OUT_JSON, JSON.stringify(out));
  const counts = data.entries.reduce((m, e) => ((m[e.kind] = (m[e.kind] || 0) + 1), m), {});
  console.log(`bestiary.json: ${JSON.stringify(counts)}, ${Object.keys(data.groups).length} groups, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
}

main().catch((e) => { console.error(e); process.exit(1); });
