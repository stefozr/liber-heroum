// Bestiary — search/filter/sort logic, plus integrity checks on the committed
// public/bestiary.json and its art (built by scripts/build-bestiary.mjs).
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  indexBestiary, emptyFilters, toggleFilter, activeFilterCount, filterEntries,
  facetCounts, facetValues, sortEntries, summaryLine, FACETS,
  abilityCategory, categorizeFeatures, CATEGORY_ORDER,
} from '../bestiary/data.js';

const ROOT = join(__dirname, '..', '..');
const raw = JSON.parse(readFileSync(join(ROOT, 'public', 'bestiary.json'), 'utf8'));
const data = indexBestiary(raw);
const { entries, groups } = data;
const byName = (n: string) => entries.find((e: any) => e.name === n);

describe('bestiary search + filters', () => {
  it('search matches every word against name, group, keywords, org and role', () => {
    const hits = filterEntries(entries, 'goblin assassin', emptyFilters(), groups);
    expect(hits.map((e: any) => e.name)).toContain('Goblin Assassin');
    // By group display name (no creature is literally named "Elves, High").
    expect(filterEntries(entries, 'elves, high', emptyFilters(), groups).length).toBeGreaterThan(5);
    expect(filterEntries(entries, 'zzzz-no-such-thing', emptyFilters(), groups)).toEqual([]);
  });

  it('ORs values inside a facet and ANDs across facets', () => {
    let f = toggleFilter(emptyFilters(), 'organization', 'Solo');
    const solos = filterEntries(entries, '', f, groups);
    expect(solos.length).toBeGreaterThan(10);
    expect(solos.every((e: any) => e.organization === 'Solo')).toBe(true);

    f = toggleFilter(f, 'organization', 'Leader');
    const both = filterEntries(entries, '', f, groups);
    expect(both.length).toBeGreaterThan(solos.length);

    f = toggleFilter(f, 'echelon', '4');
    const late = filterEntries(entries, '', f, groups);
    expect(late.length).toBeGreaterThan(0);
    expect(late.every((e: any) => e.level >= 10 && ['Solo', 'Leader'].includes(e.organization))).toBe(true);
    expect(activeFilterCount(f)).toBe(3);
    expect(activeFilterCount(toggleFilter(f, 'echelon', '4'))).toBe(2);
  });

  it("keyword facet matches any of an entry's keywords", () => {
    const undead = filterEntries(entries, '', toggleFilter(emptyFilters(), 'keyword', 'Undead'), groups);
    expect(undead.length).toBeGreaterThan(20);
    expect(undead.every((e: any) => e.keywords.includes('Undead'))).toBe(true);
  });

  it('kind facet separates monsters, retainers and terrain', () => {
    for (const kind of ['monster', 'retainer', 'terrain']) {
      const hits = filterEntries(entries, '', toggleFilter(emptyFilters(), 'kind', kind), groups);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits.every((e: any) => e.kind === kind)).toBe(true);
    }
  });

  it("facet counts ignore the facet's own selection", () => {
    const f = toggleFilter(emptyFilters(), 'organization', 'Solo');
    const counts = facetCounts(entries, '', f, groups, 'organization');
    expect(counts.get('Minion')).toBeGreaterThan(50);
    const roleCounts = facetCounts(entries, '', f, groups, 'role');
    const total = [...roleCounts.values()].reduce((a, b) => a + b, 0);
    expect(total).toBeLessThanOrEqual(filterEntries(entries, '', f, groups).length);
  });

  it('facet values come out in display order', () => {
    expect(facetValues(entries, 'echelon', groups)).toEqual(['1', '2', '3', '4']);
    const orgs = facetValues(entries, 'organization', groups);
    expect(orgs.indexOf('Minion')).toBeLessThan(orgs.indexOf('Solo'));
    const g = facetValues(entries, 'group', groups).map((v: string) => groups[v].name);
    expect([...g].sort((a, b) => a.localeCompare(b))).toEqual(g);
  });
});

describe('bestiary sort', () => {
  it('sorts by level and EV numerically, with name as the tie-break', () => {
    const lv = sortEntries(entries, 'level', 'desc', groups);
    for (let i = 1; i < lv.length; i++) expect(lv[i - 1].level).toBeGreaterThanOrEqual(lv[i].level);
    const ev = sortEntries(entries, 'ev', 'asc', groups);
    const nums = ev.map((e: any) => e.evNum ?? -1);
    for (let i = 1; i < nums.length; i++) expect(nums[i - 1]).toBeLessThanOrEqual(nums[i]);
    const names = sortEntries(entries, 'name', 'asc', groups).map((e: any) => e.name);
    expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  });

  it('does not mutate its input', () => {
    const before = entries.map((e: any) => e.id);
    sortEntries(entries, 'level', 'desc', groups);
    expect(entries.map((e: any) => e.id)).toEqual(before);
  });
});

describe('ability categories', () => {
  const dragon = byName('Crucible Dragon');
  const feat = (name: string) => dragon.features.find((f: any) => f.name === name);

  it('sorts features by action type, villain actions by cost', () => {
    expect(abilityCategory(feat('Slag Spew'))).toBe('main');
    expect(abilityCategory(feat('Thermodynamic Flight'))).toBe('maneuver');   // costs Malice, stays a maneuver
    expect(abilityCategory(feat('Polarize Aura'))).toBe('triggered');
    expect(abilityCategory(feat('Hammer and Anvil'))).toBe('triggered');      // free triggered action
    expect(abilityCategory(feat('Heart of the Forge'))).toBe('villain');
    expect(abilityCategory(feat('Solo Monster'))).toBe('features');
    const terrainAbility = entries.filter((e: any) => e.kind === 'terrain')
      .flatMap((e: any) => e.features).find((f: any) => f.ability && !f.usage);
    expect(abilityCategory(terrainAbility)).toBe('other');
  });

  it('buckets in display order, signature first, villain actions in order', () => {
    const cats = categorizeFeatures(dragon.features);
    const order = CATEGORY_ORDER.map((c: any) => c.key);
    const keys = cats.map((c: any) => c.key);
    expect(keys).toEqual([...keys].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
    expect(keys).toEqual(['features', 'main', 'maneuver', 'triggered', 'villain']);
    expect(cats.find((c: any) => c.key === 'main').features[0].signature).toBe(true);
    expect(cats.find((c: any) => c.key === 'villain').features.map((f: any) => f.cost))
      .toEqual(['Villain Action 1', 'Villain Action 2', 'Villain Action 3']);
    const total = cats.reduce((n: number, c: any) => n + c.features.length, 0);
    expect(total).toBe(dragon.features.length);
  });

  it('every stat-block feature lands in a known category', () => {
    const known = new Set(CATEGORY_ORDER.map((c: any) => c.key));
    for (const e of entries) for (const f of e.features) expect(known.has(abilityCategory(f)), `${e.id}: ${f.name}`).toBe(true);
  });
});

describe('public/bestiary.json integrity', () => {
  it('has the full Monsters book', () => {
    const count = (k: string) => entries.filter((e: any) => e.kind === k).length;
    expect(count('monster')).toBeGreaterThanOrEqual(416);
    expect(count('retainer')).toBeGreaterThanOrEqual(21);
    expect(count('terrain')).toBeGreaterThanOrEqual(35);
  });

  it('every entry is well-formed, with a unique id and a known group', () => {
    const ids = new Set();
    for (const e of entries) {
      expect(e.id, e.name).toMatch(/^[a-z0-9-]+$/);
      expect(ids.has(e.id), e.id).toBe(false);
      ids.add(e.id);
      expect(e.name, e.id).toBeTruthy();
      expect(['monster', 'retainer', 'terrain']).toContain(e.kind);
      expect(groups[e.group], `${e.id} → ${e.group}`).toBeTruthy();
      expect(Number.isInteger(e.level), e.id).toBe(true);
      expect([1, 2, 3, 4]).toContain(e.echelon);
      if (e.kind !== 'terrain') expect(e.characteristics, e.id).toHaveLength(5);
      expect(summaryLine(e)).toMatch(/^Level \d+/);
    }
    expect(data.byId.size).toBe(entries.length);
  });

  it('carries no unresolved compendium links or HTML comments', () => {
    const text = readFileSync(join(ROOT, 'public', 'bestiary.json'), 'utf8');
    expect(text).not.toMatch(/scc\.v1:/);
    expect(text).not.toMatch(/<!--/);
  });

  it('every art path exists on disk', () => {
    const withArt = entries.filter((e: any) => e.art);
    expect(withArt.length).toBeGreaterThan(200);
    for (const e of withArt) {
      expect(e.art).toMatch(/^assets\/bestiary\/.+\.webp$/);
      expect(existsSync(join(ROOT, 'public', e.art)), e.art).toBe(true);
      expect(e.artLarge, e.id).toMatch(/^assets\/bestiary\/lg\/.+\.webp$/);
      expect(existsSync(join(ROOT, 'public', e.artLarge)), e.artLarge).toBe(true);
    }
  });

  it('keeps abilities, villain actions, Malice and lore', () => {
    const dragon = byName('Crucible Dragon');
    expect(dragon.organization).toBe('Solo');
    expect(dragon.features.some((f: any) => f.signature && f.ability)).toBe(true);
    expect(dragon.features.filter((f: any) => /^Villain Action/.test(f.cost || ''))).toHaveLength(3);
    const roll = dragon.features.flatMap((f: any) => f.effects).find((e: any) => e.tiers);
    expect(roll.tiers).toHaveLength(3);
    expect(groups.dragon.lore.length).toBeGreaterThan(1000);
    expect(groups.angulotl.malice[0].features.length).toBeGreaterThan(0);
    expect(byName('Goblin Guide').advancements.length).toBeGreaterThan(0);
  });

  it('every facet has values to offer', () => {
    for (const f of FACETS) expect(facetValues(entries, f.key, groups).length, f.key).toBeGreaterThan(1);
  });
});
