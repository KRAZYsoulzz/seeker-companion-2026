import { describe, expect, it } from 'vitest';
import { sanitizePersisted } from './sanitize';
import { computeDayTotals, useAppStore } from './store';
import storage from '../test/asyncStorageMock';

describe('sanitizePersisted', () => {
  it('drops corrupt rows and keeps finite money values', () => {
    const clean = sanitizePersisted({
      days: {
        'not-a-date': { ticketItems: [{ id: 'x', name: 'Nope', price: 1, qty: 1, addons: [] }] },
        '2026-02-31': { ticketItems: [] },
        '2026-05-01': {
          ticketItems: [
            { id: '1', name: 'Solo', price: '80', qty: '2', addons: [{ name: 'Tarp', price: 10, qty: 1 }] },
            { id: 'bad', name: 'Broken', price: 'nope', qty: 1, addons: [] },
          ],
          expenses: [{ id: 'e', name: 'Gas', amount: 12.5 }, { id: 'bad', name: 'X', amount: 'nope' }],
          odoStart: '100',
          odoEnd: 140,
        },
      },
      favorites: ['Solo', 4, ''],
      customServices: [{ name: 'Special', price: 25 }, { name: '', price: 10 }],
      scopeElevations: {
        front: [{ id: 'a', text: 'Dent', timestamp: 5 }, { id: 'b', text: '   ' }],
      },
    });

    expect(Object.keys(clean.days)).toEqual(['2026-05-01']);
    const day = clean.days['2026-05-01'];
    expect(day.ticketItems).toHaveLength(1);
    expect(day.ticketItems[0].price).toBe(80);
    expect(day.ticketItems[0].qty).toBe(2);
    expect(day.ticketItems[0].addons[0]).toEqual({ name: 'Tarp', price: 10, qty: 1 });
    expect(day.expenses).toEqual([{ id: 'e', name: 'Gas', amount: 12.5 }]);
    expect(day.odoStart).toBe(100);
    expect(day.odoEnd).toBe(140);
    expect(clean.favorites).toEqual(['Solo']);
    expect(clean.customServices).toEqual([{ name: 'Special', price: 25 }]);
    expect(clean.scopeElevations.front).toEqual([{ id: 'a', text: 'Dent', timestamp: 5 }]);
    expect(clean.scopeElevations.right).toEqual([]);
    expect(computeDayTotals(day).totalEarnings).toBe(170);
  });
});

describe('useAppStore persistence', () => {
  it('rehydrates sanitized data and can erase it', async () => {
    await storage.setItem(
      'seeker-companion-store',
      JSON.stringify({
        state: {
          days: {
            '2026-06-02': {
              ticketItems: [{ id: '1', name: 'Solo', price: 90, qty: 1, addons: [] }],
              expenses: [],
              odoStart: 10,
              odoEnd: 4,
            },
          },
          favorites: ['Solo'],
          scopeElevations: { front: [{ id: 'a', text: 'Crack', timestamp: 1 }] },
        },
        version: 0,
      })
    );

    await useAppStore.persist.rehydrate();
    const hydrated = useAppStore.getState();
    expect(hydrated.days['2026-06-02'].ticketItems[0].name).toBe('Solo');
    expect(hydrated.favorites).toEqual(['Solo']);
    expect(hydrated.scopeElevations.front[0].text).toBe('Crack');

    hydrated.clearAllLocalData();
    const cleared = useAppStore.getState();
    expect(cleared.days).toEqual({});
    expect(cleared.favorites).toEqual([]);
    expect(cleared.scopeElevations).toEqual({ front: [], right: [], back: [], left: [] });
    expect(cleared.customServices).toEqual([]);
    expect(cleared.customAddons).toEqual([]);
  });
});
