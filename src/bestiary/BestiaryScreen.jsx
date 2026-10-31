// bestiary/BestiaryScreen.jsx — the Bestiary: a searchable, filterable creature list
// on the left and the selected creature's stat block on the right (a slide-over
// drawer below the tablet breakpoint).
//
// Selection is owned by App (it is part of the '#/bestiary/<id>' deep link); search,
// filters and sort are local and remembered per browser.
import React from 'react';
import { BestiaryStyles } from './bestiary-styles.js';
import { SheetStyles } from '../theme/sheet.jsx';
import { MonsterBlock } from './MonsterBlock.jsx';
import { BP } from '../theme/breakpoints.js';
import {
  loadBestiary, FACETS, emptyFilters, activeFilterCount, toggleFilter, filterEntries,
  facetCounts, facetValues, facetLabel, sortEntries, KIND_LABEL,
} from './data.js';

const { useState, useEffect, useMemo, useRef, useCallback } = React;

const LS_KEY = 'ds-bestiary-ui';
function readPrefs() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { return {}; }
}
function writePrefs(p) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(p)); } catch { /* private mode */ }
}

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'level', label: 'Lvl', num: true },
  { key: 'organization', label: 'Org' },
  { key: 'role', label: 'Role' },
  { key: 'ev', label: 'EV', num: true },
  { key: 'group', label: 'Group' },
];

function useNarrow() {
  const query = `(max-width: ${BP.tab}px)`;
  const get = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;
  const [narrow, setNarrow] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [query]);
  return narrow;
}

function FilterPanel({ data, query, filters, onToggle }) {
  return (
    <div className="bst-filters" id="bst-filters">
      {FACETS.map((f) => {
        const counts = facetCounts(data.entries, query, filters, data.groups, f.key);
        const selected = filters[f.key] || [];
        const values = facetValues(data.entries, f.key, data.groups)
          .filter((v) => counts.get(v) || selected.includes(v));
        if (!values.length) return null;
        const gloss = f.glossary ? data.glossary?.[f.glossary] : null;
        return (
          <div className="bst-facet" key={f.key} role="group" aria-label={f.label}>
            <div className="bst-facet-label">{f.label}</div>
            <div className="bst-chips">
              {values.map((v) => {
                const on = selected.includes(v);
                return (
                  <button
                    type="button" key={v}
                    className={`bst-chip${on ? ' on' : ''}`}
                    aria-pressed={on}
                    title={gloss?.[v] || undefined}
                    onClick={() => onToggle(f.key, v)}
                  >
                    {facetLabel(f.key, v, data.groups)}
                    <span className="bst-chip-n">{counts.get(v) || 0}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ListRow({ e, groupName, selected, focusable, onPick, rowRef }) {
  return (
    <button
      type="button" ref={rowRef}
      className={`bst-row${selected ? ' on' : ''}`}
      role="option" aria-selected={selected}
      data-id={e.id}
      onClick={() => onPick(e.id)}
      tabIndex={focusable ? 0 : -1}
    >
      <span className="bst-c bst-c-name">
        <span className={`bst-thumb${e.art ? '' : ' none'}${e.artIsGroup ? ' is-group' : ''}`} aria-hidden="true">
          {e.art && <img src={e.art} alt="" loading="lazy" decoding="async" />}
        </span>
        <span className="bst-row-name">{e.name}</span>
        {e.kind !== 'monster' && <span className="bst-kind-tag">{e.kind === 'terrain' ? 'Terrain' : KIND_LABEL[e.kind]}</span>}
      </span>
      <span className="bst-c bst-c-level">{e.level}</span>
      <span className="bst-c bst-c-organization">{e.organization || e.terrainType || '—'}</span>
      <span className="bst-c bst-c-role">{e.role || '—'}</span>
      <span className="bst-c bst-c-ev">{e.evNum ?? '—'}</span>
      <span className="bst-c bst-c-group">{groupName}</span>
    </button>
  );
}

export function BestiaryScreen({ selectedId, onSelect }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const prefs = useMemo(readPrefs, []);
  const [query, setQuery] = useState(prefs.query || '');
  const [filters, setFilters] = useState(() => ({ ...emptyFilters(), ...(prefs.filters || {}) }));
  const [sort, setSort] = useState(prefs.sort || { key: 'name', dir: 'asc' });
  const [filtersOpen, setFiltersOpen] = useState(prefs.filtersOpen ?? false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const narrow = useNarrow();

  const searchRef = useRef(null);
  const listRef = useRef(null);
  const rowRefs = useRef(new Map());
  const detailRef = useRef(null);
  const returnFocusRef = useRef(null);

  useEffect(() => {
    let live = true;
    loadBestiary().then((d) => live && setData(d), (e) => live && setError(e));
    return () => { live = false; };
  }, []);

  useEffect(() => { writePrefs({ query, filters, sort, filtersOpen }); }, [query, filters, sort, filtersOpen]);

  const results = useMemo(() => {
    if (!data) return [];
    return sortEntries(filterEntries(data.entries, query, filters, data.groups), sort.key, sort.dir, data.groups);
  }, [data, query, filters, sort]);

  // Desktop always shows something: the selection, else the first result.
  const selected = data && selectedId ? data.byId.get(selectedId) : null;
  const shown = selected || (!narrow ? results[0] : null) || null;

  const pick = useCallback((id) => {
    onSelect(id);
    if (narrow) {
      returnFocusRef.current = rowRefs.current.get(id) || document.activeElement;
      setDrawerOpen(true);
    }
  }, [onSelect, narrow]);

  // A deep link on a phone opens straight into the drawer.
  useEffect(() => { if (narrow && selectedId && data?.byId.has(selectedId)) setDrawerOpen(true); }, [narrow, data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!narrow) setDrawerOpen(false); }, [narrow]);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    const el = returnFocusRef.current;
    if (el && el.focus) requestAnimationFrame(() => el.focus());
  }, []);

  // New selection: reset the detail pane's scroll, keep the row in view.
  useEffect(() => {
    if (detailRef.current) detailRef.current.scrollTop = 0;
    const row = shown && rowRefs.current.get(shown.id);
    if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
  }, [shown?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // '/' focuses search; Esc closes the drawer.
  useEffect(() => {
    const onKey = (ev) => {
      if (ev.key === 'Escape' && drawerOpen) { ev.preventDefault(); closeDrawer(); return; }
      const t = ev.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (ev.key === '/' && !typing && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, closeDrawer]);

  useEffect(() => {
    if (drawerOpen) requestAnimationFrame(() => detailRef.current?.querySelector('.bst-drawer-close')?.focus());
  }, [drawerOpen]);

  // ↑/↓/Home/End move through the list (roving tabindex).
  const onListKey = (ev) => {
    if (!results.length) return;
    const idx = shown ? results.findIndex((e) => e.id === shown.id) : -1;
    let next = null;
    if (ev.key === 'ArrowDown') next = Math.min(results.length - 1, idx + 1);
    else if (ev.key === 'ArrowUp') next = Math.max(0, idx - 1);
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = results.length - 1;
    if (next == null) return;
    ev.preventDefault();
    const id = results[next].id;
    onSelect(id);
    requestAnimationFrame(() => rowRefs.current.get(id)?.focus());
  };

  const onSearchKey = (ev) => {
    if (ev.key === 'ArrowDown' && results.length) {
      ev.preventDefault();
      const id = (shown && results.some((e) => e.id === shown.id)) ? shown.id : results[0].id;
      onSelect(id);
      requestAnimationFrame(() => rowRefs.current.get(id)?.focus());
    } else if (ev.key === 'Enter' && results.length) {
      pick(results[0].id);
    }
  };

  const toggleSort = (key) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'level' || key === 'ev' ? 'desc' : 'asc' }));
  const onToggle = (key, v) => setFilters((f) => toggleFilter(f, key, v));
  const nFilters = activeFilterCount(filters);
  const reset = () => { setFilters(emptyFilters()); setQuery(''); };

  if (error) {
    return (
      <div className="bst bst-msg"><BestiaryStyles />
        <p>The bestiary couldn’t be opened ({String(error.message || error)}).</p>
      </div>
    );
  }
  if (!data) {
    return <div className="bst bst-msg"><BestiaryStyles /><p>Opening the bestiary…</p></div>;
  }

  const activeChips = FACETS.flatMap((f) => (filters[f.key] || []).map((v) => ({ key: f.key, v, label: facetLabel(f.key, v, data.groups) })));

  return (
    <div className="bst">
      <BestiaryStyles />
      <SheetStyles />
      <section className="bst-list-pane" aria-label="Creatures">
        <div className="bst-toolbar">
          <input
            ref={searchRef}
            type="search"
            className="bst-search"
            placeholder={`Search ${data.entries.length} creatures…  ( / )`}
            aria-label="Search the bestiary"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
          />
          <button
            type="button"
            className={`bst-tool${filtersOpen ? ' on' : ''}`}
            aria-expanded={filtersOpen}
            aria-controls="bst-filters"
            onClick={() => setFiltersOpen((o) => !o)}
          >
            Filters{nFilters > 0 && <span className="bst-tool-n">{nFilters}</span>}
          </button>
          {(nFilters > 0 || query) && <button type="button" className="bst-tool" onClick={reset}>Reset</button>}
        </div>

        {filtersOpen && <FilterPanel data={data} query={query} filters={filters} onToggle={onToggle} />}

        {activeChips.length > 0 && !filtersOpen && (
          <div className="bst-active">
            {activeChips.map((c) => (
              <button type="button" key={`${c.key}:${c.v}`} className="bst-chip on" onClick={() => onToggle(c.key, c.v)} title="Remove filter">
                {c.label} <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        )}

        <div className="bst-count" aria-live="polite">
          {results.length === data.entries.length ? `${results.length} creatures` : `${results.length} of ${data.entries.length}`}
        </div>

        <div className="bst-table">
          <div className="bst-thead" role="row">
            {COLUMNS.map((c) => (
              <button
                type="button" key={c.key}
                className={`bst-th bst-c-${c.key}${sort.key === c.key ? ' on' : ''}`}
                onClick={() => toggleSort(c.key)}
                aria-label={`Sort by ${c.label}`}
              >
                {c.label}{sort.key === c.key && <span aria-hidden="true">{sort.dir === 'asc' ? ' ▲' : ' ▼'}</span>}
              </button>
            ))}
          </div>
          <div className="bst-rows" role="listbox" aria-label="Creatures" ref={listRef} onKeyDown={onListKey}>
            {results.map((e, i) => (
              <ListRow
                key={e.id} e={e}
                groupName={data.groups[e.group]?.name || e.group}
                selected={shown?.id === e.id}
                focusable={shown ? shown.id === e.id || (i === 0 && !results.some((r) => r.id === shown.id)) : i === 0}
                onPick={pick}
                rowRef={(el) => { if (el) rowRefs.current.set(e.id, el); else rowRefs.current.delete(e.id); }}
              />
            ))}
            {!results.length && <div className="bst-empty">No creature answers to that description.</div>}
          </div>
        </div>
      </section>

      {narrow && drawerOpen && <div className="bst-scrim" onClick={closeDrawer} aria-hidden="true" />}
      <aside
        className={`bst-detail${narrow ? ' is-drawer' : ''}${drawerOpen ? ' open' : ''}`}
        ref={detailRef}
        aria-label="Stat block"
        {...(narrow ? { role: 'dialog', 'aria-modal': drawerOpen, hidden: !drawerOpen } : {})}
      >
        {narrow && (
          <button type="button" className="bst-drawer-close" onClick={closeDrawer} aria-label="Back to the list">‹ Back</button>
        )}
        {shown
          ? <MonsterBlock entry={shown} data={data} onSelect={(id) => onSelect(id)} />
          : <div className="bst-msg"><p>Choose a creature.</p></div>}
      </aside>
    </div>
  );
}
