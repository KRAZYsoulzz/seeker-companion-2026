import type {
  AddonSelection,
  DayData,
  ExpenseItem,
  ScopeDamageItem,
  ScopeElevations,
  TicketItem,
} from './store';

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const ELEVATION_IDS = ['front', 'right', 'back', 'left'] as const;

export interface SanitizedPersisted {
  days: Record<string, DayData>;
  favorites: string[];
  customServices: { name: string; price: number }[];
  customAddons: { name: string; price: number }[];
  scopeElevations: ScopeElevations;
}

function finiteNumber(value: unknown, fallback = Number.NaN): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : fallback;
}

function isRealDateKey(key: string): boolean {
  if (!DATE_KEY.test(key)) return false;
  const [year, month, day] = key.split('-').map((part) => Number(part));
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function asRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const record = raw as Record<string, unknown>;
  const nested = record.state;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const state = nested as Record<string, unknown>;
    if ('days' in state || 'favorites' in state || 'scopeElevations' in state) return state;
  }
  return record;
}

function sanitizeAddon(raw: unknown): AddonSelection | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.name !== 'string' || !record.name.trim()) return null;
  const price = finiteNumber(record.price);
  if (!Number.isFinite(price)) return null;
  return { name: record.name, price, qty: Math.max(1, Math.round(finiteNumber(record.qty, 1))) };
}

function sanitizeTicket(raw: unknown): TicketItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.name !== 'string' || !record.name.trim()) return null;
  const price = finiteNumber(record.price);
  if (!Number.isFinite(price)) return null;
  const addons = Array.isArray(record.addons)
    ? record.addons.map(sanitizeAddon).filter((addon): addon is AddonSelection => addon !== null)
    : [];
  const item: TicketItem = {
    id: record.id,
    name: record.name,
    price,
    qty: Math.max(1, Math.round(finiteNumber(record.qty, 1))),
    addons,
  };
  if (typeof record.notes === 'string') item.notes = record.notes;
  if (record._engTime && typeof record._engTime === 'object') {
    const time = record._engTime as Record<string, unknown>;
    item._engTime = {
      h: Math.max(0, Math.round(finiteNumber(time.h, 0))),
      m: Math.max(0, Math.round(finiteNumber(time.m, 0))),
    };
  }
  return item;
}

function sanitizeExpense(raw: unknown): ExpenseItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.name !== 'string') return null;
  const amount = finiteNumber(record.amount);
  if (!Number.isFinite(amount)) return null;
  return { id: record.id, name: record.name, amount };
}

function sanitizeDay(raw: unknown): DayData {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    ticketItems: Array.isArray(record.ticketItems)
      ? record.ticketItems.map(sanitizeTicket).filter((item): item is TicketItem => item !== null)
      : [],
    expenses: Array.isArray(record.expenses)
      ? record.expenses.map(sanitizeExpense).filter((item): item is ExpenseItem => item !== null)
      : [],
    odoStart: finiteNumber(record.odoStart, 0),
    odoEnd: finiteNumber(record.odoEnd, 0),
  };
}

function sanitizeScopeItem(raw: unknown): ScopeDamageItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.text !== 'string' || !record.text.trim()) return null;
  return { id: record.id, text: record.text, timestamp: finiteNumber(record.timestamp, 0) };
}

function sanitizeScope(raw: unknown): ScopeElevations {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    front: sanitizeElevation(record.front),
    right: sanitizeElevation(record.right),
    back: sanitizeElevation(record.back),
    left: sanitizeElevation(record.left),
  };
}

function sanitizeElevation(raw: unknown): ScopeDamageItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(sanitizeScopeItem).filter((item): item is ScopeDamageItem => item !== null);
}

function sanitizePricedList(raw: unknown): { name: string; price: number }[] {
  if (!Array.isArray(raw)) return [];
  const items: { name: string; price: number }[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.name !== 'string' || !record.name.trim()) continue;
    const price = finiteNumber(record.price);
    if (!Number.isFinite(price) || price < 0) continue;
    items.push({ name: record.name.trim(), price });
  }
  return items;
}

/** Drop corrupt persisted records so a bad save cannot crash the UI. */
export function sanitizePersisted(raw: unknown): SanitizedPersisted {
  const record = asRecord(raw);
  const days: Record<string, DayData> = {};
  if (record.days && typeof record.days === 'object' && !Array.isArray(record.days)) {
    for (const [key, value] of Object.entries(record.days as Record<string, unknown>)) {
      if (!isRealDateKey(key)) continue;
      days[key] = sanitizeDay(value);
    }
  }
  const favorites = Array.isArray(record.favorites)
    ? record.favorites.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  const scope = sanitizeScope(record.scopeElevations);
  for (const id of ELEVATION_IDS) {
    if (!Array.isArray(scope[id])) scope[id] = [];
  }
  return {
    days,
    favorites,
    customServices: sanitizePricedList(record.customServices),
    customAddons: sanitizePricedList(record.customAddons),
    scopeElevations: scope,
  };
}
