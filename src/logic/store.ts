import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sanitizePersisted } from './sanitize';

export interface AddonSelection {
  name: string;
  price: number;
  qty: number;
}

export interface TicketItem {
  id: string;
  name: string;
  price: number;
  qty: number;
  addons: AddonSelection[];
  notes?: string;
  _engTime?: { h: number; m: number };
}

export interface ExpenseItem {
  id: string;
  name: string;
  amount: number;
}

export type ElevationId = 'front' | 'right' | 'back' | 'left';

export interface ScopeDamageItem {
  id: string;
  text: string;
  timestamp: number;
}

export type ScopeElevations = Record<ElevationId, ScopeDamageItem[]>;

export function emptyScopeElevations(): ScopeElevations {
  return { front: [], right: [], back: [], left: [] };
}

export interface DayData {
  ticketItems: TicketItem[];
  expenses: ExpenseItem[];
  odoStart: number;
  odoEnd: number;
}

function emptyDay(): DayData {
  return { ticketItems: [], expenses: [], odoStart: 0, odoEnd: 0 };
}

export function todayStr(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shiftDate(dateStr: string, delta: number): string {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + delta);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Helper to compute day totals from a DayData, with optional search query filter
export function computeDayTotals(day: DayData, q?: string) {
  const queries = q?.split(',').map(s => s.trim().toLowerCase()).filter(Boolean) || [];
  const hasQuery = queries.length > 0;

  const totalEarnings = day.ticketItems.reduce((sum, item) => {
    const itemName = item.name.toLowerCase();
    const parentMatches = hasQuery ? queries.some(query => itemName.includes(query)) : true;
    
    const matchingAddons = (item.addons || []).filter(a => {
      if (!hasQuery) return true;
      const addonName = a.name.toLowerCase();
      return parentMatches || queries.some(query => addonName.includes(query));
    });
    
    const addonTotal = matchingAddons.reduce((s, a) => s + a.price * a.qty, 0);

    if (hasQuery && !parentMatches && matchingAddons.length === 0) return sum;

    const parentPrice = (!hasQuery || parentMatches) ? item.price * item.qty : 0;
    
    return sum + parentPrice + addonTotal;
  }, 0);

  const totalExpenses = day.expenses.reduce((sum, e) => {
    if (hasQuery && !queries.some(query => e.name.toLowerCase().includes(query))) return sum;
    return sum + e.amount;
  }, 0);

  const totalAddons = day.ticketItems.reduce((sum, item) => {
    const itemName = item.name.toLowerCase();
    const parentMatches = hasQuery ? queries.some(query => itemName.includes(query)) : true;
    const matchingAddons = (item.addons || []).filter(a => {
      if (!hasQuery) return true;
      const addonName = a.name.toLowerCase();
      return parentMatches || queries.some(query => addonName.includes(query));
    });
    if (hasQuery && !parentMatches && matchingAddons.length === 0) return sum;
    return sum + matchingAddons.length;
  }, 0);

  const jobs = day.ticketItems.reduce((count, item) => {
    const itemName = item.name.toLowerCase();
    const parentMatches = hasQuery ? queries.some(query => itemName.includes(query)) : true;
    const anyAddonMatch = (item.addons || []).some(a => queries.some(q => a.name.toLowerCase().includes(q)));
    if (hasQuery && !parentMatches && !anyAddonMatch) return count;
    return count + 1;
  }, 0);

  const miles = day.odoEnd > day.odoStart ? day.odoEnd - day.odoStart : 0;
  
  return { totalEarnings, totalExpenses, net: totalEarnings - totalExpenses, totalAddons, miles, jobs };
}

interface AppState {
  currentDate: string;
  days: Record<string, DayData>;

  setCurrentDate: (date: string) => void;
  goToPrevDay: () => void;
  goToNextDay: () => void;
  getCurrentDay: () => DayData;

  addService: (name: string, price: number) => void;
  removeService: (id: string) => void;
  updateServiceQty: (id: string, qty: number) => void;
  updateServiceNotes: (id: string, notes: string) => void;
  updateServiceAddons: (id: string, addons: AddonSelection[]) => void;
  updateServicePrice: (id: string, price: number) => void;
  updateEngineerTime: (id: string, hours: number, minutes: number, newPrice: number) => void;

  addExpense: (name: string, amount: number) => void;
  removeExpense: (id: string) => void;
  setOdo: (start: number, end: number) => void;

  favorites: string[];
  toggleFavorite: (name: string) => void;

  customServices: { name: string; price: number }[];
  addCustomService: (name: string, price: number) => void;
  removeCustomService: (name: string) => void;

  customAddons: { name: string; price: number }[];
  addCustomAddon: (name: string, price: number) => void;
  removeCustomAddon: (name: string) => void;

  scopeElevations: ScopeElevations;
  addScopeItems: (elevation: ElevationId, texts: string[]) => void;
  updateScopeItem: (elevation: ElevationId, id: string, newText: string) => void;
  removeScopeItem: (elevation: ElevationId, id: string) => void;
  clearScopeElevation: (elevation: ElevationId) => void;
  clearAllScope: () => void;
  replaceScopeElevations: (elevations: ScopeElevations) => void;
  clearAllLocalData: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      currentDate: todayStr(),
      days: {},

      setCurrentDate: (date) => set({ currentDate: date }),
      goToPrevDay: () => set((state) => ({ currentDate: shiftDate(state.currentDate, -1) })),
      goToNextDay: () => set((state) => ({ currentDate: shiftDate(state.currentDate, 1) })),

      getCurrentDay: () => {
        const state = get();
        return state.days[state.currentDate] || emptyDay();
      },

      addService: (name, price) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, ticketItems: [...day.ticketItems, { id: Date.now().toString() + Math.random().toString(), name, price, qty: 1, addons: [] }] } } };
      }),

      removeService: (id) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, ticketItems: day.ticketItems.filter(item => item.id !== id) } } };
      }),

      updateServiceQty: (id, qty) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, ticketItems: day.ticketItems.map(item => item.id === id ? { ...item, qty: Math.max(1, qty) } : item) } } };
      }),

      updateServiceNotes: (id, notes) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, ticketItems: day.ticketItems.map(item => item.id === id ? { ...item, notes } : item) } } };
      }),

      updateServiceAddons: (id, addons) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, ticketItems: day.ticketItems.map(item => item.id === id ? { ...item, addons } : item) } } };
      }),

      updateServicePrice: (id, price) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, ticketItems: day.ticketItems.map(item => item.id === id ? { ...item, price } : item) } } };
      }),

      updateEngineerTime: (id, hours, minutes, newPrice) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, ticketItems: day.ticketItems.map(item => item.id === id ? { ...item, price: newPrice, _engTime: { h: hours, m: minutes } } : item) } } };
      }),

      addExpense: (name, amount) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, expenses: [...day.expenses, { id: Date.now().toString() + Math.random().toString(), name, amount }] } } };
      }),

      removeExpense: (id) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, expenses: day.expenses.filter(e => e.id !== id) } } };
      }),

      setOdo: (start, end) => set((state) => {
        const date = state.currentDate;
        const day = state.days[date] || emptyDay();
        return { days: { ...state.days, [date]: { ...day, odoStart: start, odoEnd: end } } };
      }),

      // Favorites
      favorites: [] as string[],
      toggleFavorite: (name: string) => set((state) => {
        const has = state.favorites.includes(name);
        return { favorites: has ? state.favorites.filter(f => f !== name) : [...state.favorites, name] };
      }),

      // Custom services saved to catalog (deduplicated by name)
      customServices: [] as { name: string; price: number }[],
      addCustomService: (name: string, price: number) => set((state) => {
        const key = name.trim().toLowerCase();
        const filtered = state.customServices.filter(s => s.name.trim().toLowerCase() !== key);
        return { customServices: [...filtered, { name: name.trim(), price }] };
      }),
      removeCustomService: (name: string) => set((state) => ({
        customServices: state.customServices.filter(s => s.name !== name)
      })),

      // Custom addons saved (deduplicated by name)
      customAddons: [] as { name: string; price: number }[],
      addCustomAddon: (name: string, price: number) => set((state) => {
        const key = name.trim().toLowerCase();
        const filtered = state.customAddons.filter(a => a.name.trim().toLowerCase() !== key);
        return { customAddons: [...filtered, { name: name.trim(), price }] };
      }),
      removeCustomAddon: (name: string) => set((state) => ({
        customAddons: state.customAddons.filter(a => a.name !== name)
      })),

      // Exterior Scope Sheet (Front / Right / Back / Left)
      scopeElevations: emptyScopeElevations(),
      addScopeItems: (elevation, texts) => set((state) => {
        const valid = texts.map(t => t.trim()).filter(Boolean);
        if (valid.length === 0) return state;
        const current = state.scopeElevations || emptyScopeElevations();
        const now = Date.now();
        const additions: ScopeDamageItem[] = valid.map((text, idx) => ({
          id: `${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          text,
          timestamp: now,
        }));
        return {
          scopeElevations: {
            ...current,
            [elevation]: [...(current[elevation] || []), ...additions],
          },
        };
      }),
      updateScopeItem: (elevation, id, newText) => set((state) => {
        const trimmed = newText.trim();
        if (!trimmed) return state;
        const current = state.scopeElevations || emptyScopeElevations();
        return {
          scopeElevations: {
            ...current,
            [elevation]: (current[elevation] || []).map((item) =>
              item.id === id ? { ...item, text: trimmed } : item
            ),
          },
        };
      }),
      removeScopeItem: (elevation, id) => set((state) => {
        const current = state.scopeElevations || emptyScopeElevations();
        return {
          scopeElevations: {
            ...current,
            [elevation]: (current[elevation] || []).filter((item) => item.id !== id),
          },
        };
      }),
      clearScopeElevation: (elevation) => set((state) => {
        const current = state.scopeElevations || emptyScopeElevations();
        return {
          scopeElevations: {
            ...current,
            [elevation]: [],
          },
        };
      }),
      clearAllScope: () => set({ scopeElevations: emptyScopeElevations() }),
      replaceScopeElevations: (elevations) => set({
        scopeElevations: {
          front: elevations?.front || [],
          right: elevations?.right || [],
          back: elevations?.back || [],
          left: elevations?.left || [],
        },
      }),

      clearAllLocalData: () => set({
        days: {},
        favorites: [],
        customServices: [],
        customAddons: [],
        scopeElevations: emptyScopeElevations(),
        currentDate: todayStr(),
      }),
    }),
    {
      name: 'seeker-companion-store',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        days: state.days,
        favorites: state.favorites,
        customServices: state.customServices,
        customAddons: state.customAddons,
        scopeElevations: state.scopeElevations,
      }),
      merge: (persistedState, currentState) => {
        const data = sanitizePersisted(persistedState);
        return {
          ...currentState,
          days: data.days,
          favorites: data.favorites,
          customServices: data.customServices,
          customAddons: data.customAddons,
          scopeElevations: data.scopeElevations,
        };
      },
    }
  )
);
