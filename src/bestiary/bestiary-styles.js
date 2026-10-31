// bestiary/bestiary-styles.js — styles for the Bestiary screen (list + stat block).
// Builds on the shared theme tokens; stat blocks reuse SHEET_CSS (.statblock/.sb-*)
// and RELIQUARY_CSS's ability-card rules.
import React from 'react';
import { MQ } from '../theme/breakpoints.js';

const BESTIARY_CSS = `
.bst {
  position: absolute; inset: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  max-width: 1680px; margin: 0 auto;
  min-height: 0;
}
.bst-msg { display: flex; align-items: center; justify-content: center; padding: 40px 16px; }
.bst-msg p { font-family: var(--hand); font-style: italic; color: var(--ink-3); font-size: var(--fs-8); }

/* ── list pane ── */
.bst-list-pane {
  display: flex; flex-direction: column; min-height: 0; min-width: 0;
  border-right: 1px solid var(--line);
  background: var(--surface-panel);
}
.bst-toolbar { display: flex; gap: 8px; padding: 14px 16px 10px; align-items: stretch; }
.bst-search {
  flex: 1; min-width: 0;
  background: rgba(0,0,0,0.35); border: 1px solid var(--line-2);
  color: var(--ink); font-family: var(--mono); font-size: var(--fs-5);
  letter-spacing: 0.06em; padding: 9px 11px;
}
.bst-search:focus { outline: none; border-color: var(--gold-deep); box-shadow: 0 0 0 1px var(--gold-glow); }
.bst-search::placeholder { color: var(--ink-3); }
.bst-tool {
  background: transparent; border: 1px solid var(--line-2); color: var(--ink-2);
  font-family: var(--mono); font-size: var(--fs-3); letter-spacing: 0.2em; text-transform: uppercase;
  padding: 0 12px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
}
.bst-tool:hover { color: var(--gold-2); border-color: var(--gold-deep); }
.bst-tool.on { color: var(--gold-2); border-color: var(--gold); background: var(--tint-accent); }
.bst-tool-n {
  background: var(--gold); color: var(--btn-primary-ink); border-radius: 8px;
  padding: 0 6px; font-size: var(--fs-2); letter-spacing: 0.05em;
}

.bst-filters {
  padding: 4px 16px 10px; border-bottom: 1px solid var(--line);
  max-height: 46%; overflow-y: auto; flex-shrink: 0;
}
.bst-facet { padding: 6px 0; }
.bst-facet + .bst-facet { border-top: 1px dashed var(--line); }
.bst-facet-label {
  font-family: var(--mono); font-size: var(--fs-2); color: var(--ink-3);
  letter-spacing: 0.24em; text-transform: uppercase; margin-bottom: 5px;
}
.bst-chips, .bst-active { display: flex; flex-wrap: wrap; gap: 4px; }
.bst-active { padding: 0 16px 8px; }
.bst-chip {
  background: rgba(0,0,0,0.25); border: 1px solid var(--line-2); color: var(--ink-2);
  font-family: var(--serif); font-size: var(--fs-6); padding: 2px 8px; cursor: pointer;
  display: inline-flex; align-items: baseline; gap: 5px; line-height: 1.4;
}
.bst-chip:hover { border-color: var(--gold-deep); color: var(--ink); }
.bst-chip.on { border-color: var(--gold); color: var(--gold-2); background: var(--tint-accent); }
.bst-chip-n { font-family: var(--mono); font-size: var(--fs-2); color: var(--ink-3); }
.bst-chip.on .bst-chip-n { color: var(--gold-deep); }

.bst-count {
  padding: 2px 16px 6px; font-family: var(--mono); font-size: var(--fs-2);
  color: var(--ink-3); letter-spacing: 0.22em; text-transform: uppercase;
}

.bst-table { display: flex; flex-direction: column; min-height: 0; flex: 1; }
.bst-thead, .bst-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 36px 66px 78px 40px 120px;
  gap: 8px; align-items: center; padding: 0 16px;
}
.bst-thead { border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); background: rgba(0,0,0,0.2); }
.bst-th {
  background: none; border: 0; padding: 7px 0; text-align: left; cursor: pointer;
  font-family: var(--mono); font-size: var(--fs-2); letter-spacing: 0.16em; text-transform: uppercase;
  color: var(--ink-3); white-space: nowrap; overflow: hidden;
}
.bst-th:hover, .bst-th.on { color: var(--gold-2); }
.bst-rows { overflow-y: auto; min-height: 0; flex: 1; padding-bottom: 16px; }
.bst-row {
  width: 100%; background: transparent; border: 0; border-left: 2px solid transparent;
  border-bottom: 1px solid rgba(255,255,255,0.03);
  color: var(--ink-2); text-align: left; cursor: pointer; min-height: 38px;
  font-family: var(--serif); font-size: var(--fs-7);
}
.bst-row:hover { background: rgba(255,255,255,0.03); color: var(--ink); }
.bst-row.on { background: var(--grad-card-sel); border-left-color: var(--gold); color: var(--ink); }
.bst-row:focus-visible { outline: 1px solid var(--gold); outline-offset: -1px; }
.bst-c { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bst-row .bst-c-level, .bst-row .bst-c-ev { font-family: var(--mono); font-size: var(--fs-5); color: var(--ink-2); }
.bst-row .bst-c-organization, .bst-row .bst-c-role, .bst-row .bst-c-group { font-size: var(--fs-6); color: var(--ink-3); }
.bst-row.on .bst-c-organization, .bst-row.on .bst-c-role, .bst-row.on .bst-c-group { color: var(--ink-2); }
.bst-c-name { display: flex; align-items: center; gap: 8px; }
.bst-row-name { overflow: hidden; text-overflow: ellipsis; }
.bst-thumb {
  flex: 0 0 26px; width: 26px; height: 26px; border-radius: 50%; overflow: hidden;
  border: 1px solid var(--line-2); background: var(--bg-2);
}
.bst-thumb img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 20%; display: block; }
.bst-thumb.is-group img { opacity: 0.45; filter: grayscale(0.5); }
.bst-thumb.none { background: radial-gradient(circle, var(--bg-3), var(--bg-1)); }
.bst-kind-tag {
  flex-shrink: 0; font-family: var(--mono); font-size: var(--fs-1); letter-spacing: 0.18em;
  text-transform: uppercase; color: var(--gold-deep); border: 1px solid var(--gold-deep); padding: 0 4px;
}
.bst-empty { padding: 24px 16px; font-family: var(--hand); font-style: italic; color: var(--ink-3); }

/* ── detail pane ── */
.bst-detail {
  min-height: 0; min-width: 0; overflow-y: auto;
  padding: 18px 24px 40px;  /* top padding is cancelled by .bst-tabs' sticky top */
  background: var(--surface-panel);
}
.bst-block { max-width: 760px; margin: 0 auto; }
.bst-art {
  position: relative; margin: 0 0 14px; height: 300px;
  border: 1px solid var(--line); background: radial-gradient(ellipse at 50% 40%, var(--bg-3), var(--bg-0));
  box-shadow: var(--shadow-frame);
  display: flex; align-items: center; justify-content: center; overflow: hidden;
}
.bst-art img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
.bst-art.is-group img { width: 100%; height: 100%; object-fit: cover; opacity: 0.55; }
.bst-art figcaption {
  position: absolute; left: 0; right: 0; bottom: 0; padding: 6px 10px;
  background: linear-gradient(0deg, rgba(0,0,0,0.75), transparent);
  font-family: var(--mono); font-size: var(--fs-2); letter-spacing: 0.2em; text-transform: uppercase; color: var(--ink-2);
}
.bst-art-none { height: 96px; }
.bst-art-btn {
  all: unset; box-sizing: border-box; position: relative; cursor: zoom-in;
  width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
}
.bst-art-btn:focus-visible { outline: 1px solid var(--gold); outline-offset: -3px; }
.bst-art-zoom {
  position: absolute; top: 8px; right: 8px; width: 28px; height: 28px;
  display: flex; align-items: center; justify-content: center;
  background: rgba(0,0,0,0.55); border: 1px solid var(--line-2); color: var(--gold-2);
  font-size: var(--fs-8); opacity: 0; transition: opacity .15s;
}
.bst-art-btn:hover .bst-art-zoom, .bst-art-btn:focus-visible .bst-art-zoom { opacity: 1; }

/* ── lightbox (portaled to <body>) ── */
.bst-lightbox {
  position: fixed; inset: 0; z-index: 200;
  background: rgba(4,4,8,0.92);
  display: flex; align-items: center; justify-content: center; padding: 16px;
  cursor: zoom-out;
}
.bst-lightbox-fig { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; cursor: default; }
.bst-lightbox-fig img {
  max-width: 92vw; max-height: 84vh; object-fit: contain; display: block;
  border: 1px solid var(--gold-deep); box-shadow: 0 0 0 4px rgba(176,138,72,0.12), 0 20px 60px rgba(0,0,0,0.7);
  background: var(--bg-0);
}
.bst-lightbox-fig figcaption {
  font-family: var(--display-2); color: var(--ink); font-size: var(--fs-9); letter-spacing: 0.06em; text-align: center;
}
.bst-lightbox-close {
  position: absolute; top: 12px; right: 12px; min-width: 44px; min-height: 44px;
  background: var(--bg-1); border: 1px solid var(--line-2); color: var(--gold-2);
  font-size: var(--fs-9); cursor: pointer;
}
.bst-lightbox-close:hover, .bst-lightbox-close:focus-visible { border-color: var(--gold); outline: none; }

/* ── stat-block categories ── */
/* ── stat-block section tabs ── */
/* The sentinel carries the gap above the strip, so the tab-switch scroll math in
   MonsterBlock can read the strip's resting position from the sentinel's bottom.
   The negative sticky top cancels the pane's top padding: stuck, the strip sits
   flush with the pane's edge with nothing scrolling above it. */
.bst-tabs-gap { height: 16px; }
.bst-tabs {
  position: sticky; top: -18px; z-index: 3;
  display: flex; flex-wrap: wrap; gap: 0 2px;
  margin: 0 -24px 14px; padding: 4px 24px 0;
  background: var(--bg-0);
  border-bottom: 1px solid var(--line-2);
}
.bst-tab {
  flex: 0 0 auto;
  background: none; border: 0; border-bottom: 2px solid transparent;
  padding: 9px 9px 8px; cursor: pointer; white-space: nowrap; min-height: 40px;
  font-family: var(--display-2); font-weight: 600; font-size: var(--fs-4);
  letter-spacing: 0.1em; text-transform: uppercase; color: var(--ink-3);
  display: inline-flex; align-items: baseline; gap: 5px;
}
.bst-tab:hover { color: var(--ink); }
.bst-tab.on { color: var(--gold-2); border-bottom-color: var(--gold); }
.bst-tab:focus-visible { outline: 1px solid var(--gold); outline-offset: -2px; }
.bst-tab-n { font-family: var(--mono); font-weight: 400; font-size: var(--fs-2); color: var(--ink-3); letter-spacing: 0.05em; }
.bst-tab.on .bst-tab-n { color: var(--gold-deep); }
.bst-tabpanel { min-height: 120px; }
.bst-related-note { font-family: var(--hand); font-style: italic; color: var(--ink-3); margin: 0 0 8px; }
.bst-malice + .bst-malice { margin-top: 14px; }
.bst-malice-h {
  display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; margin-bottom: 4px;
  font-family: var(--display-2); color: var(--ink); font-size: var(--fs-7); letter-spacing: 0.06em;
}
.bst-malice-lock { font-family: var(--mono); font-size: var(--fs-2); color: var(--ink-3); letter-spacing: 0.14em; text-transform: uppercase; }
.bst-malice.is-locked .bst-features { opacity: 0.55; }
.bst-art-none span { font-size: 2rem; color: var(--gold-deep); opacity: 0.6; }

.bst-head { margin-bottom: 10px; }
.bst-eyebrow {
  font-family: var(--mono); font-size: var(--fs-2); color: var(--gold-deep);
  letter-spacing: 0.3em; text-transform: uppercase;
}
.bst-name {
  font-family: var(--display-2); font-weight: 700; font-size: 1.6rem; color: var(--ink);
  margin: 2px 0 4px; letter-spacing: 0.02em; line-height: 1.15;
}
.bst-sub {
  display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: baseline;
  font-family: var(--serif); font-style: italic; color: var(--ink-2); font-size: var(--fs-8);
}
.bst-ev {
  font-family: var(--mono); font-style: normal; font-size: var(--fs-4); color: var(--gold-2);
  letter-spacing: 0.14em; border: 1px solid var(--gold-deep); padding: 0 6px;
}
.bst-kw { margin-top: 4px; }
.bst-flavor { font-family: var(--serif); font-style: italic; color: var(--ink-2); font-size: var(--fs-8); margin: 6px 0 10px; }
.bst-statblock { margin-bottom: 12px; background: rgba(0,0,0,0.18); }
.bst-statblock .kv-row.kv-src { grid-template-columns: 110px 1fr; }

.bst-features { display: flex; flex-direction: column; gap: 10px; }
.bst-icon { margin-right: 6px; font-size: 0.9em; }
.bst-ability .ac-name { display: inline-flex; align-items: baseline; }
.bst-roll-label {
  margin-top: 10px; font-family: var(--mono); font-size: 0.625rem; color: var(--ink-3);
  letter-spacing: 0.18em; text-transform: uppercase;
}
/* Doubled class: SheetStyles mounts after this sheet and its .trait-block padding would win. */
.bst-trait.bst-trait, .bst-trait.bst-trait:first-child, .bst-trait.bst-trait:last-child {
  border: 1px solid var(--line); padding: 10px 14px; background: rgba(0,0,0,0.12);
}
.bst-trait .trait-name { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.bst-trait .trait-name .bst-icon { margin-right: 0; }
.bst-trait-body .ac-effect { font-family: var(--serif); font-size: var(--fs-8); color: var(--ink); margin-top: 6px; line-height: 1.45; }
.bst-trait-body .ac-effect b { color: var(--gold-2); }
.bst-trait-body .ac-roll {
  display: grid; grid-template-columns: 64px 1fr; gap: 3px 12px;
  font-family: var(--serif); font-size: var(--fs-8); margin-top: 4px;
}
.bst-trait-body .ac-roll .t { font-family: var(--mono); font-weight: 700; }
.bst-trait-body .ac-roll .t.tier-1 { color: var(--tier1-t); } .bst-trait-body .ac-roll .e.tier-1 { color: var(--tier1-e); }
.bst-trait-body .ac-roll .t.tier-2 { color: var(--tier2-t); } .bst-trait-body .ac-roll .e.tier-2 { color: var(--tier2-e); }
.bst-trait-body .ac-roll .t.tier-3 { color: var(--tier3-t); } .bst-trait-body .ac-roll .e.tier-3 { color: var(--tier3-e); }


.bst-lore { font-family: var(--serif); font-size: var(--fs-8); color: var(--ink); line-height: 1.55; }
.bst-lore-p { margin: 0 0 10px; }
.bst-lore-p .rt-p, .bst-lore-p .rt-h { display: block; margin: 10px 0 0; }
.bst-lore-p .rt-quote { display: block; border-left: 2px solid var(--gold-deep); padding: 4px 12px; margin: 0 0 10px; color: var(--ink-2); font-style: italic; }
.bst-lore-p .rt-list { display: block; margin: 0 0 10px; }
.bst-lore-p .rt-li { display: list-item; margin-left: 18px; }
.bst-lore-h { font-family: var(--display-2); color: var(--gold-2); font-size: var(--fs-8); letter-spacing: 0.06em; margin: 14px 0 6px; }
.bst-table-wrap { overflow-x: auto; margin: 0 0 12px; }
.bst-lore-table { border-collapse: collapse; width: 100%; font-size: var(--fs-7); }
.bst-lore-table th, .bst-lore-table td { border: 1px solid var(--line); padding: 4px 8px; text-align: left; vertical-align: top; }
.bst-lore-table th { color: var(--gold-2); font-family: var(--display-2); font-weight: 600; background: rgba(0,0,0,0.2); }

.bst-kin { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 4px; }
.bst-kin-btn {
  width: 100%; text-align: left; background: rgba(0,0,0,0.2); border: 1px solid var(--line);
  color: var(--ink); padding: 6px 10px; cursor: pointer; display: flex; flex-direction: column; gap: 1px;
  font-family: var(--serif); font-size: var(--fs-7);
}
.bst-kin-btn:hover { border-color: var(--gold-deep); }
.bst-kin-meta { font-family: var(--mono); font-size: var(--fs-2); color: var(--ink-3); letter-spacing: 0.12em; text-transform: uppercase; }

.bst-drawer-close {
  position: sticky; top: 0; z-index: 2; display: block; margin: -4px 0 10px;
  background: var(--bg-1); border: 1px solid var(--line-2); color: var(--gold-2);
  font-family: var(--mono); font-size: var(--fs-4); letter-spacing: 0.2em; text-transform: uppercase;
  padding: 10px 14px; min-height: 44px; cursor: pointer;
}
.bst-scrim { position: fixed; inset: 0; background: var(--surface-backdrop); z-index: 40; }

${MQ.rail} {
  .bst { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); }
  .bst-thead, .bst-row { grid-template-columns: minmax(0, 1fr) 34px 64px 74px 38px; }
  .bst-c-group { display: none; }
  .bst-detail { padding: 16px 18px 36px; }
  .bst-tabs { top: -16px; margin-left: -18px; margin-right: -18px; padding-left: 18px; padding-right: 18px; }
}

${MQ.tab} {
  .bst { grid-template-columns: minmax(0, 1fr); }
  .bst-list-pane { border-right: 0; }
  .bst-thead, .bst-row { grid-template-columns: minmax(0, 1fr) 34px 64px 74px 38px 110px; }
  .bst-c-group { display: block; }
  .bst-detail.is-drawer {
    position: fixed; top: 0; right: 0; bottom: 0; width: min(100vw, 640px); z-index: 41;
    background: var(--bg-0); border-left: 1px solid var(--line-2);
    box-shadow: -12px 0 40px rgba(0,0,0,0.5);
    padding: 12px 16px 32px;
  }
  .bst-detail.is-drawer[hidden] { display: none; }
  /* Drawer: a full-width Back bar pinned at the very top, the tab strip pinned under it. */
  .bst-detail.is-drawer { padding-top: 0; }
  .bst-detail.is-drawer .bst-drawer-close {
    margin: 0 -16px 12px; width: calc(100% + 32px); text-align: left;
    border-width: 0 0 1px; background: var(--bg-0); padding: 0 16px; height: 44px;
  }
  /* One sideways-scrolling row in the drawer: a wrapped strip would eat the small screen. */
  .bst-detail.is-drawer .bst-tabs {
    top: 44px; margin-left: -16px; margin-right: -16px; padding-left: 16px; padding-right: 16px;
    flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none;
  }
  .bst-detail.is-drawer .bst-tabs::-webkit-scrollbar { display: none; }
  .bst-art:not(.bst-art-none) { height: 240px; }
}

${MQ.phone} {
  .bst-toolbar { padding: 10px 16px 8px; }
  .bst-thead, .bst-row { grid-template-columns: minmax(0, 1fr) 36px 76px; gap: 8px; }
  .bst-c-role, .bst-c-ev, .bst-c-group { display: none; }
  .bst-row { min-height: 44px; }
  .bst-name { font-size: 1.35rem; }
  .bst-art:not(.bst-art-none) { height: 200px; }
  .bst-statblock .kv-row.kv-src { grid-template-columns: 1fr; }
  .bst-statblock .sb-stat { padding: 5px 2px; }
  .bst-statblock .sb-stat .lbl { font-size: var(--fs-1); letter-spacing: 0.04em; }
  .bst-trait-body .ac-roll { grid-template-columns: 1fr; }
}
`;

const BestiaryStyles = () => React.createElement('style', {}, BESTIARY_CSS);

export { BESTIARY_CSS, BestiaryStyles };
