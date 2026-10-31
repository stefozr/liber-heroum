// bestiary/MonsterBlock.jsx — one creature's full stat block for the Bestiary's
// detail pane: art, stats, abilities and traits in printed order, then the group's
// Malice features and lore.
//
// It reuses the play sheet's stat-block CSS (.statblock/.sb-*) and the ability-card
// vocabulary (.ability-card/.ac-*), but renders effects itself: monster abilities
// interleave effects, power rolls and Malice spends in source order, which
// AbilityCard's fixed layout would reorder.
import React from 'react';
import { createPortal } from 'react-dom';
import { renderRich, PowerRoll, Tag, actionTagClass } from '../theme/primitives.jsx';
import { summaryLine, KIND_LABEL, categorizeFeatures } from './data.js';

const TIER_LABELS = ['≤ 11', '12–16', '≥ 17'];
const CHAR_NAMES = ['Might', 'Agility', 'Reason', 'Intuition', 'Presence'];
const fmtMod = (n) => (n > 0 ? `+${n}` : `${n}`);

/** One effect step: lead-in text, then (if any) its power-roll table. */
function Effect({ effect }) {
  const { label, cost, text, roll, tiers } = effect;
  const head = cost || label;
  return (
    <>
      {text && (
        <div className="ac-effect">
          {head && <b>{head}{/[.:!?]$/.test(head) ? '' : (cost ? ':' : '.')}</b>} {renderRich(text)}
        </div>
      )}
      {tiers && (
        <>
          <div className="bst-roll-label">{roll ? `Power Roll ${roll}` : 'Power Roll'}</div>
          <PowerRoll rows={tiers.map((t, i) => [TIER_LABELS[i], t])} />
        </>
      )}
    </>
  );
}

/** A stat-block feature: abilities as cards, traits as prose blocks. */
export function Feature({ feature: f, levelTag }) {
  const effects = (f.effects || []).map((e, i) => <Effect key={i} effect={e} />);
  const villain = /^villain action/i.test(f.cost || '');
  if (!f.ability) {
    return (
      <div className="trait-block bst-trait">
        <div className="trait-name">
          {f.icon && <span className="bst-icon" aria-hidden="true">{f.icon}</span>}{f.name}
          {f.cost && <span className="cost-tag">{f.cost}</span>}
          {levelTag}
        </div>
        <div className="bst-trait-body">{effects}</div>
      </div>
    );
  }
  return (
    <div className={`ability-card bst-ability${f.signature ? ' sig' : ''}${villain ? ' heroic' : ''}`}>
      <div className="ac-row">
        <span className="ac-name">
          {f.icon && <span className="bst-icon" aria-hidden="true">{f.icon}</span>}{f.name}
        </span>
        <span className="ac-tags">
          {f.usage && <span className={`ac-action ${actionTagClass(f.usage)}`}>{f.usage}</span>}
          {f.cost && <span className="ac-cost">{f.cost}</span>}
          {f.signature && <Tag kind="gold" title="Signature ability">SIG</Tag>}
          {levelTag}
        </span>
      </div>
      {f.keywords?.length > 0 && <div className="ac-keywords">{f.keywords.join(' · ')}</div>}
      {(f.trigger || f.distance || f.target) && (
        <div className="ac-meta">
          {f.trigger && <><b>Trigger</b><span>{renderRich(f.trigger)}</span></>}
          {f.distance && <><b>Distance</b><span>{f.distance}</span></>}
          {f.target && <><b>Target</b><span>{f.target}</span></>}
        </div>
      )}
      {effects}
    </div>
  );
}

// ───────── lore ─────────

/**
 * Group lore is book markdown: paragraphs, #### headings, | tables |, > sidebars and
 * - lists. Tables and headings are handled here; everything else goes through the
 * app's renderRich so the prose looks like the rest of the app.
 */
export function Lore({ text }) {
  const out = [];
  const heading = (h) => out.push(<h4 className="bst-lore-h" key={`h${out.length}`}>{h}</h4>);
  // Each block renders on its own: renderRich emits a lone leading paragraph
  // inline, so joining blocks would run their paragraphs together.
  const prose = (t) => out.push(<div className="bst-lore-p" key={`p${out.length}`}>{renderRich(t)}</div>);
  for (const b of String(text || '').split(/\n{2,}/)) {
    const t = b.trim();
    if (!t) continue;
    if (/^\|/.test(t)) {
      const rows = t.split('\n').filter((r) => !/^\|\s*:?-{2,}/.test(r.trim()))
        .map((r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      const [head, ...body] = rows;
      out.push(
        <div className="bst-table-wrap" key={`t${out.length}`}>
          <table className="bst-lore-table">
            <thead><tr>{head.map((c, i) => <th key={i}>{renderRich(c)}</th>)}</tr></thead>
            <tbody>{body.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{renderRich(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>);
      continue;
    }
    // A heading, possibly glued to its first paragraph by a single newline.
    const h = t.match(/^#{1,6}\s+(.+?)(?:\n([\s\S]+))?$/);
    if (h) { heading(h[1]); if (h[2]) prose(h[2]); continue; }
    prose(t);
  }
  return <div className="bst-lore">{out}</div>;
}

// ───────── the block ─────────

/**
 * The stat block's sections as a tab strip, so the panel shows one section at a
 * time instead of one very long scroll. `tabs` is [{ key, label, count?, body }].
 *
 * The strip is sticky inside the detail pane. Switching tabs while it is stuck
 * scrolls back to just under it, so the new section starts at its top rather than
 * wherever the old one was scrolled to.
 */
function Tabs({ tabs, active, onChange, idBase }) {
  const listRef = React.useRef(null);
  const sentinelRef = React.useRef(null);
  const current = tabs.find((t) => t.key === active) || tabs[0];

  const choose = (key, focus) => {
    onChange(key);
    const list = listRef.current;
    const pane = list?.closest('.bst-detail');
    const sentinel = sentinelRef.current;
    if (pane && sentinel) {
      // Where the strip sits unstuck (just under the sentinel), and where it sits
      // stuck (the pane's top padding plus its sticky offset), in pane coordinates.
      const natural = sentinel.getBoundingClientRect().bottom - pane.getBoundingClientRect().top + pane.scrollTop;
      const stuck = (parseFloat(getComputedStyle(pane).paddingTop) || 0) + (parseFloat(getComputedStyle(list).top) || 0);
      if (pane.scrollTop > natural - stuck) pane.scrollTop = natural - stuck;
      // Keep the active tab visible when the strip scrolls sideways.
      list.querySelector(`[data-tab="${key}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    if (focus) requestAnimationFrame(() => list?.querySelector(`[data-tab="${key}"]`)?.focus());
  };

  const onKey = (ev) => {
    const i = tabs.indexOf(current);
    let next = null;
    if (ev.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (ev.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = tabs.length - 1;
    if (next == null) return;
    ev.preventDefault();
    choose(tabs[next].key, true);
  };

  if (!current) return null;
  return (
    <>
      <div ref={sentinelRef} className="bst-tabs-gap" aria-hidden="true" />
      <div className="bst-tabs" role="tablist" aria-label="Stat block sections" ref={listRef} onKeyDown={onKey}>
        {tabs.map((t) => {
          const on = t.key === current.key;
          return (
            <button
              type="button" role="tab" key={t.key} data-tab={t.key}
              id={`${idBase}-tab-${t.key}`}
              aria-selected={on} aria-controls={`${idBase}-panel`}
              tabIndex={on ? 0 : -1}
              className={`bst-tab${on ? ' on' : ''}`}
              title={t.label}
              aria-label={t.count != null ? `${t.label} (${t.count})` : t.label}
              onClick={() => choose(t.key, false)}
            >
              {t.short || t.label}{t.count != null && <span className="bst-tab-n" aria-hidden="true">{t.count}</span>}
            </button>
          );
        })}
      </div>
      <div className="bst-tabpanel" role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-tab-${current.key}`}>
        {current.body()}
      </div>
    </>
  );
}

// ───────── portrait lightbox ─────────

/**
 * Full-screen view of a creature's art. Portaled to <body> so the phone drawer's
 * stacking context can't trap it. Esc is caught in the capture phase and stopped,
 * so it closes only this and not the drawer underneath.
 */
function Lightbox({ src, alt, caption, onClose }) {
  const closeRef = React.useRef(null);
  React.useEffect(() => {
    const prev = document.activeElement;
    closeRef.current?.focus();
    const onKey = (ev) => {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (prev && prev.focus) prev.focus();
    };
  }, [onClose]);
  return createPortal(
    <div className="bst-lightbox" role="dialog" aria-modal="true" aria-label={alt}
      onClick={(ev) => { if (ev.target === ev.currentTarget) onClose(); }}>
      <button type="button" className="bst-lightbox-close" ref={closeRef} onClick={onClose} aria-label="Close">✕</button>
      <figure className="bst-lightbox-fig">
        <img src={src} alt={alt} />
        <figcaption>{caption}</figcaption>
      </figure>
    </div>,
    document.body,
  );
}

// ───────── sections ─────────

/**
 * The group featureblocks that apply to this creature. Dragons each have their own
 * Malice block ("Crucible Dragon Malice"), so a name match narrows the list;
 * otherwise every block of the group applies (demons/undead/war dogs by level).
 */
function groupBlocksFor(e, group) {
  const blocks = group?.malice || [];
  const malice = blocks.filter((m) => m.kind === 'malice');
  const own = malice.filter((m) => m.name.toLowerCase().startsWith(e.name.toLowerCase()));
  return { malice: own.length ? own : malice, other: blocks.filter((m) => m.kind !== 'malice') };
}

export function MonsterBlock({ entry: e, data, onSelect }) {
  const [zoomed, setZoomed] = React.useState(null);   // entry id whose art is enlarged
  const unzoom = React.useCallback(() => setZoomed(null), []);
  // The chosen tab outlives the creature: browsing solos on "Villain Actions" stays
  // there. A creature without that section falls back to its first tab.
  const [tab, setTab] = React.useState(null);
  if (!e) return null;
  const group = data.groups[e.group];
  const categories = categorizeFeatures(e.features);
  const blocks = groupBlocksFor(e, group);
  const maliceCount = blocks.malice.reduce((n, m) => n + m.features.length, 0);
  const artAlt = e.artIsGroup ? `${group?.name || ''} illustration` : e.name;
  const kin = data.entries.filter((x) => x.group === e.group && x.id !== e.id);
  const roleAdv = e.kind === 'retainer' && e.role ? data.roleAdvancements?.[e.role] : null;
  const stats = [
    ['Size', e.size],
    ['Speed', e.speed],
    ['Stamina', e.stamina],
    ['Stability', e.stability],
    ['Free Strike', e.freeStrike],
  ].filter(([, v]) => v != null && v !== '');
  const rows = [
    ['Immunity', e.immunity],
    ['Weakness', e.weakness],
    ['Movement', e.movement],
    ['With Captain', e.withCaptain],
    ...(e.extraStats || []).map((s) => [s.name, s.value]),
  ].filter(([, v]) => v);

  const featureList = (list, levelTags = false) => (
    <div className="bst-features">
      {list.map((f, i) => (
        <Feature key={`${f.name}-${i}`} feature={f}
          levelTag={levelTags && f.level != null && <span className="cost-tag">LV {f.level}</span>} />
      ))}
    </div>
  );
  const tabs = [];
  for (const c of categories) {
    tabs.push({ key: c.key, label: c.label, short: c.short, count: c.features.length, body: () => featureList(c.features) });
    // Group-wide feature blocks (Ajax's Tactical Stance) follow the features.
    if (c.key === 'features') {
      blocks.other.forEach((m, i) => tabs.push({
        key: `block-${i}`, label: m.name, count: m.features.length,
        body: () => <>{m.flavor && <p className="bst-flavor">{renderRich(m.flavor)}</p>}{featureList(m.features)}</>,
      }));
    }
  }
  if (blocks.malice.length) {
    tabs.push({
      key: 'malice', label: 'Malice', count: maliceCount,
      body: () => blocks.malice.map((m, i) => {
        const locked = m.level != null && m.level > e.level;
        return (
          <div className={`bst-malice${locked ? ' is-locked' : ''}`} key={`${m.name}-${i}`}>
            {(blocks.malice.length > 1 || m.level != null) && (
              <div className="bst-malice-h">
                {m.name}{m.level != null && <span className="cost-tag">LV {m.level}+</span>}
                {locked && <span className="bst-malice-lock">above this creature’s level</span>}
              </div>
            )}
            {m.flavor && <p className="bst-flavor">{renderRich(m.flavor)}</p>}
            {featureList(m.features)}
          </div>
        );
      }),
    });
  }
  if (e.advancements?.length) {
    tabs.push({ key: 'advancement', label: 'Advancement', count: e.advancements.length, body: () => featureList(e.advancements, true) });
  }
  if (roleAdv?.length) {
    tabs.push({ key: 'role-advancement', label: `${e.role} role advancement`, short: `${e.role}`, count: roleAdv.length, body: () => featureList(roleAdv, true) });
  }
  if (group?.lore) {
    tabs.push({ key: 'lore', label: 'Lore', body: () => <Lore text={group.lore} /> });
  }
  if (kin.length) {
    tabs.push({
      key: 'related', label: `More ${group?.name || 'from this group'}`, short: 'Related', count: kin.length,
      body: () => (
        <>
          <p className="bst-related-note">More from {group?.name || 'this group'}</p>
          <ul className="bst-kin">
            {kin.map((k) => (
              <li key={k.id}>
                <button type="button" className="bst-kin-btn" onClick={() => onSelect(k.id)}>
                  <span>{k.name}</span><span className="bst-kin-meta">{summaryLine(k)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  return (
    <article className="bst-block" aria-labelledby={`bst-name-${e.id}`}>
      {e.art ? (
        <figure className={`bst-art${e.artIsGroup ? ' is-group' : ''}`}>
          <button type="button" className="bst-art-btn" onClick={() => setZoomed(e.id)} aria-label={`View larger: ${artAlt}`}>
            <img src={e.art} alt={artAlt} loading="lazy" decoding="async" />
            <span className="bst-art-zoom" aria-hidden="true">⤢</span>
          </button>
          {e.artIsGroup && <figcaption>{group?.name} — group illustration</figcaption>}
        </figure>
      ) : (
        <div className="bst-art bst-art-none" aria-hidden="true"><span>✠</span></div>
      )}

      <header className="bst-head">
        <div className="bst-eyebrow">{group?.name || KIND_LABEL[e.kind]}</div>
        <h2 className="bst-name" id={`bst-name-${e.id}`}>{e.name}</h2>
        <div className="bst-sub">
          <span>{summaryLine(e)}</span>
          {e.ev && <span className="bst-ev">EV {e.ev}</span>}
        </div>
        {e.keywords?.length > 0 && <div className="kit-meta-line bst-kw">{e.keywords.join(' · ')}</div>}
      </header>

      {e.flavor && <p className="bst-flavor">{renderRich(e.flavor)}</p>}

      <div className="statblock bst-statblock">
        {stats.length > 0 && (
          <div className="sb-stats" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
            {stats.map(([k, v]) => (
              <div className="sb-stat" key={k}><div className="lbl">{k}</div><div className="val">{v}</div></div>
            ))}
          </div>
        )}
        {e.characteristics && (
          <div className="sb-chars">
            {CHAR_NAMES.map((k, i) => (
              <div className="sb-char" key={k} title={k}>
                <div className="lbl">{k.slice(0, 3)}</div>
                <div className="val">{fmtMod(e.characteristics[i])}</div>
              </div>
            ))}
          </div>
        )}
        {rows.length > 0 && (
          <div className="kv-row kv-src">
            {rows.map(([k, v]) => (
              <React.Fragment key={k}><span className="k">{k}</span><span className="v">{v}</span></React.Fragment>
            ))}
          </div>
        )}
      </div>

      <Tabs tabs={tabs} active={tab} onChange={setTab} idBase={`bst-${e.id}`} />

      {zoomed === e.id && (
        <Lightbox
          src={e.artLarge || e.art}
          alt={artAlt}
          caption={e.artIsGroup ? `${e.name} · ${group?.name} group illustration` : e.name}
          onClose={unzoom}
        />
      )}
    </article>
  );
}
