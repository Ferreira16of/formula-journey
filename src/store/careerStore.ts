// Estado global: carreira atual, configurações e saves no navegador.
import { create } from 'zustand';
import type { CareerState, SessionResult, SessionType, Settings } from '../game/types';
import { DEFAULT_SETTINGS } from '../game/settings';
import * as C from '../game/career';
import type { PlayerDraft } from '../game/core';
import { fullName } from '../game/core';
import { CATEGORIES } from '../game/data/categories';
import type { Setup } from '../race3d/vehicle/vehicle';
import { DEFAULT_SETUP } from '../race3d/vehicle/vehicle';

export interface SaveMeta {
  slot: number;
  name: string;
  year: number;
  category: string;
  team: string;
  updatedAt: number;
}

const META_KEY = 'fj:saves';
const SETTINGS_KEY = 'fj:settings';
const slotKey = (n: number) => `fj:slot:${n}`;

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}

export interface PendingSession {
  type: SessionType;
  mode: 'pilotar' | 'assistir';
  setup: Setup;
}

interface Store {
  career: CareerState | null;
  settings: Settings;
  saves: SaveMeta[];
  pending: PendingSession | null;
  setups: Record<string, Setup>;
  newCareer: (draft: PlayerDraft) => void;
  load: (slot: number) => boolean;
  deleteSave: (slot: number) => void;
  closeCareer: () => void;
  acceptOffer: (id: string) => void;
  setProgram: (program: string) => void;
  simulate: (type: SessionType) => SessionResult | null;
  applyResult: (type: SessionType, result: SessionResult) => void;
  completeRound: () => void;
  startNextSeason: (offerId: string | 'stay') => void;
  updateSettings: (s: Partial<Settings>) => void;
  setPending: (p: PendingSession | null) => void;
  saveSetup: (key: string, s: Setup) => void;
}

function persist(c: CareerState) {
  writeJSON(slotKey(c.slot), c);
  const p = c.drivers[c.playerId];
  const team = p.teamId ? c.teams[p.teamId]?.name ?? '—' : 'Sem equipe';
  const meta: SaveMeta = { slot: c.slot, name: fullName(p), year: c.year, category: CATEGORIES[c.season.category].shortName, team, updatedAt: Date.now() };
  const list = readJSON<SaveMeta[]>(META_KEY, []).filter((m) => m.slot !== c.slot);
  list.push(meta);
  list.sort((a, b) => b.updatedAt - a.updatedAt);
  writeJSON(META_KEY, list);
  return list;
}

function mutate(get: () => Store, set: (p: Partial<Store>) => void, fn: (c: CareerState) => void) {
  const cur = get().career;
  if (!cur) return;
  const next = structuredClone(cur);
  fn(next);
  const saves = persist(next);
  set({ career: next, saves });
}

export const useStore = create<Store>((set, get) => ({
  career: null,
  settings: { ...DEFAULT_SETTINGS, ...readJSON<Partial<Settings>>(SETTINGS_KEY, {}) },
  saves: readJSON<SaveMeta[]>(META_KEY, []),
  pending: null,
  setups: readJSON<Record<string, Setup>>('fj:setups', {}),

  newCareer: (draft) => {
    const used = new Set(get().saves.map((s) => s.slot));
    let slot = 1;
    while (used.has(slot)) slot++;
    const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    const c = C.newCareer(draft, seed, slot);
    const saves = persist(c);
    set({ career: c, saves });
  },
  load: (slot) => {
    const c = readJSON<CareerState | null>(slotKey(slot), null);
    if (!c || c.version !== C.SAVE_VERSION) return false;
    set({ career: c });
    return true;
  },
  deleteSave: (slot) => {
    try {
      localStorage.removeItem(slotKey(slot));
    } catch {
      /* ignora */
    }
    const list = readJSON<SaveMeta[]>(META_KEY, []).filter((m) => m.slot !== slot);
    writeJSON(META_KEY, list);
    set({ saves: list, career: get().career?.slot === slot ? null : get().career });
  },
  closeCareer: () => set({ career: null }),
  acceptOffer: (id) => mutate(get, set, (c) => C.acceptOffer(c, id)),
  setProgram: (program) =>
    mutate(get, set, (c) => {
      const w = C.currentWeekend(c);
      if (w) (w as typeof w & { program?: string }).program = program;
    }),
  simulate: (type) => {
    let res: SessionResult | null = null;
    mutate(get, set, (c) => {
      res = C.simulateWeekendSession(c, type);
      if (res) {
        C.applySessionResult(c, type, res);
        const w = C.currentWeekend(c);
        if (w && type === 'practice') w.practiceBonus = Math.max(w.practiceBonus, 0.0025);
      }
    });
    return res;
  },
  applyResult: (type, result) =>
    mutate(get, set, (c) => {
      C.applySessionResult(c, type, result);
      const w = C.currentWeekend(c);
      if (w && type === 'practice') w.practiceBonus = Math.max(w.practiceBonus, 0.004);
    }),
  completeRound: () => mutate(get, set, (c) => C.completeRound(c)),
  startNextSeason: (offerId) => mutate(get, set, (c) => C.startNextSeason(c, offerId)),
  updateSettings: (s) => {
    const settings = { ...get().settings, ...s };
    writeJSON(SETTINGS_KEY, settings);
    set({ settings });
  },
  setPending: (p) => set({ pending: p }),
  saveSetup: (key, s) => {
    const setups = { ...get().setups, [key]: s };
    writeJSON('fj:setups', setups);
    set({ setups });
  },
}));

export function setupKey(cat: string, track: string) {
  return `${cat}|${track}`;
}

export function getSetup(cat: string, track: string): Setup {
  return useStore.getState().setups[setupKey(cat, track)] ?? { ...DEFAULT_SETUP };
}
