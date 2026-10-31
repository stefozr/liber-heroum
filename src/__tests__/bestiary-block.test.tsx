// MonsterBlock — the stat block's section tabs, against the real bestiary data.
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { indexBestiary } from '../bestiary/data.js';
import { MonsterBlock } from '../bestiary/MonsterBlock.jsx';

const data = indexBestiary(JSON.parse(readFileSync(join(__dirname, '..', '..', 'public', 'bestiary.json'), 'utf8')));
const entry = (name: string) => data.entries.find((e: any) => e.name === name);
const noop = () => {};

afterEach(() => cleanup());

const tabNames = () => screen.getAllByRole('tab').map((t) => t.textContent!.replace(/\d+$/, ''));

describe('MonsterBlock tabs', () => {
  it('shows one section at a time, in category order', () => {
    render(<MonsterBlock entry={entry('Crucible Dragon')} data={data} onSelect={noop} />);
    expect(tabNames()).toEqual([
      'Features', 'Main', 'Maneuvers', 'Triggered', 'Villain', 'Malice', 'Lore', 'Related',
    ]);
    // First tab is open; other sections are not rendered.
    expect(screen.getByRole('tab', { name: /Features/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Solo Monster')).toBeTruthy();
    expect(screen.queryByText('Heart of the Forge')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /Villain Actions/ }));
    expect(screen.getByText('Heart of the Forge')).toBeTruthy();
    expect(screen.queryByText('Solo Monster')).toBeNull();
  });

  it('keeps the chosen tab when the creature changes, falling back when it has none', () => {
    const { rerender } = render(<MonsterBlock entry={entry('Crucible Dragon')} data={data} onSelect={noop} />);
    fireEvent.click(screen.getByRole('tab', { name: /Villain Actions/ }));

    rerender(<MonsterBlock entry={entry('Gloom Dragon')} data={data} onSelect={noop} />);
    expect(screen.getByRole('tab', { name: /Villain Actions/ }).getAttribute('aria-selected')).toBe('true');

    // A minion has no villain actions: its first tab shows instead.
    rerender(<MonsterBlock entry={entry('Angulotl Cleaver')} data={data} onSelect={noop} />);
    expect(screen.queryByRole('tab', { name: /Villain Actions/ })).toBeNull();
    expect(screen.getAllByRole('tab')[0].getAttribute('aria-selected')).toBe('true');
  });

  it('arrow keys move between tabs', () => {
    render(<MonsterBlock entry={entry('Crucible Dragon')} data={data} onSelect={noop} />);
    const list = screen.getByRole('tablist');
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: /Main Actions/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: /More Dragons/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('retainers get an Advancement tab', () => {
    render(<MonsterBlock entry={entry('Goblin Guide')} data={data} onSelect={noop} />);
    expect(tabNames()).toContain('Advancement');
    fireEvent.click(screen.getByRole('tab', { name: /^Advancement/ }));
    expect(screen.getAllByText(/^LV \d+$/).length).toBeGreaterThan(0);
  });
});
