import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { AtlasDataset, CalcMonSet, CalcStats, GameMode } from '../types';
import { loadAtlasData } from '../lib/data';

export type EncounterStatus = 'party' | 'caught' | 'alive' | 'boxed' | 'dead' | 'missed';
const VALID_STATUSES = new Set<EncounterStatus>(['party', 'caught', 'alive', 'boxed', 'dead', 'missed']);
const VALID_MODES = new Set<GameMode>(['easy', 'default', 'restricted', 'hardcore']);

export interface RouteEncounterLog {
  pokemon: string;
  speciesId?: number;
  nickname?: string;
  status: EncounterStatus;
  shiny?: boolean;
  isStarter?: boolean;
  level?: number;
  nature?: string;
  ability?: string;
  item?: string;
  gender?: 'M' | 'F';
  moves?: string[];
  ivs?: CalcStats;
  evs?: CalcStats;
  evoHistory?: { pokemon: string; speciesId?: number; ability?: string }[];
}

export interface TrackerState {
  runName: string;
  starter: string;
  capsCleared: string[];
  bossesBeaten: string[];
  tmsCollected: string[];
  megaStonesCollected: string[];
  encounters: Record<string, RouteEncounterLog>;
  calcTeam: CalcMonSet[];
}

const DEFAULT_TRACKER: TrackerState = {
  runName: 'My Radical Red Run',
  starter: '',
  capsCleared: [],
  bossesBeaten: [],
  tmsCollected: [],
  megaStonesCollected: [],
  encounters: {},
  calcTeam: [],
};

const STORAGE_KEYS = {
  theme: 'rr-atlas-theme',
  mode: 'rr-atlas-mode',
  spoilers: 'rr-atlas-hide-spoilers',
  tracker: 'rr-atlas-tracker',
  randomizer: 'rr-atlas-randomizer',
};

function sanitizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return Array.from(new Set(val.filter((x): x is string => typeof x === 'string' && x.length > 0)));
}

function sanitizeCalcStats(raw: unknown, fallback: number): CalcStats {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const clamp = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(252, Math.round(v))) : fallback;
  return {
    hp: clamp(obj.hp),
    atk: clamp(obj.atk),
    def: clamp(obj.def),
    spa: clamp(obj.spa),
    spd: clamp(obj.spd),
    spe: clamp(obj.spe),
  };
}

function sanitizeCalcTeam(raw: unknown): CalcMonSet[] {
  if (!Array.isArray(raw)) return [];
  const out: CalcMonSet[] = [];
  for (const item of raw.slice(0, 30)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const m = item as Record<string, unknown>;
    if (typeof m.speciesName !== 'string' || !m.speciesName.trim()) continue;
    out.push({
      id: typeof m.id === 'string' && m.id ? m.id : `mon-${Math.random().toString(36).slice(2, 9)}`,
      nickname: typeof m.nickname === 'string' ? m.nickname : undefined,
      speciesName: m.speciesName.trim(),
      speciesId: typeof m.speciesId === 'number' && Number.isFinite(m.speciesId) ? m.speciesId : undefined,
      level: typeof m.level === 'number' && Number.isFinite(m.level) ? Math.max(1, Math.min(100, Math.round(m.level))) : 50,
      nature: typeof m.nature === 'string' && m.nature ? m.nature : 'Serious',
      ability: typeof m.ability === 'string' ? m.ability : '',
      item: typeof m.item === 'string' ? m.item : '',
      gender: m.gender === 'M' || m.gender === 'F' ? m.gender : undefined,
      moves: Array.isArray(m.moves) ? m.moves.filter((x): x is string => typeof x === 'string').slice(0, 4) : [],
      ivs: sanitizeCalcStats(m.ivs, 31),
      evs: sanitizeCalcStats(m.evs, 0),
      curHpPct: typeof m.curHpPct === 'number' && Number.isFinite(m.curHpPct) ? Math.max(1, Math.min(100, m.curHpPct)) : 100,
      source: m.source === 'paste' || m.source === 'tracker' || m.source === 'manual' ? m.source : 'manual',
    });
  }
  return out;
}

function sanitizeTracker(raw: unknown): TrackerState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_TRACKER };
  const obj = raw as Record<string, unknown>;
  const encounters: Record<string, RouteEncounterLog> = {};
  if (obj.encounters && typeof obj.encounters === 'object' && !Array.isArray(obj.encounters)) {
    for (const [loc, entry] of Object.entries(obj.encounters as Record<string, unknown>)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const e = entry as Record<string, unknown>;
      if (typeof e.pokemon !== 'string' || !e.pokemon.trim()) continue;
      const status: EncounterStatus =
        typeof e.status === 'string' && VALID_STATUSES.has(e.status as EncounterStatus)
          ? (e.status as EncounterStatus)
          : 'caught';
      encounters[loc] = {
        pokemon: e.pokemon.trim(),
        speciesId: typeof e.speciesId === 'number' && Number.isFinite(e.speciesId) ? e.speciesId : undefined,
        nickname: typeof e.nickname === 'string' ? e.nickname : undefined,
        status,
        shiny: typeof e.shiny === 'boolean' ? e.shiny : undefined,
        isStarter: typeof e.isStarter === 'boolean' ? e.isStarter : undefined,
        level: typeof e.level === 'number' && Number.isFinite(e.level) ? Math.max(1, Math.min(100, Math.round(e.level))) : undefined,
        nature: typeof e.nature === 'string' && e.nature ? e.nature : undefined,
        ability: typeof e.ability === 'string' && e.ability ? e.ability : undefined,
        item: typeof e.item === 'string' ? e.item : undefined,
        gender: e.gender === 'M' || e.gender === 'F' ? e.gender : undefined,
        moves: Array.isArray(e.moves) ? e.moves.filter((x): x is string => typeof x === 'string').slice(0, 4) : undefined,
        ivs: e.ivs && typeof e.ivs === 'object' ? sanitizeCalcStats(e.ivs, 31) : undefined,
        evs: e.evs && typeof e.evs === 'object' ? sanitizeCalcStats(e.evs, 0) : undefined,
        evoHistory: Array.isArray(e.evoHistory)
          ? e.evoHistory
              .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object' && !Array.isArray(h)))
              .filter((h) => typeof h.pokemon === 'string' && h.pokemon.trim())
              .slice(-5)
              .map((h) => ({
                pokemon: (h.pokemon as string).trim(),
                speciesId: typeof h.speciesId === 'number' && Number.isFinite(h.speciesId) ? h.speciesId : undefined,
                ability: typeof h.ability === 'string' ? h.ability : undefined,
              }))
          : undefined,
      };
    }
  }
  return {
    runName: typeof obj.runName === 'string' && obj.runName.trim() ? obj.runName : DEFAULT_TRACKER.runName,
    starter: typeof obj.starter === 'string' ? obj.starter : '',
    capsCleared: sanitizeStringArray(obj.capsCleared),
    bossesBeaten: sanitizeStringArray(obj.bossesBeaten),
    tmsCollected: sanitizeStringArray(obj.tmsCollected),
    megaStonesCollected: sanitizeStringArray(obj.megaStonesCollected),
    encounters,
    calcTeam: sanitizeCalcTeam(obj.calcTeam),
  };
}

function readStorage<T>(key: string, fallback: T, validate?: (val: unknown) => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    return validate ? validate(parsed) : (parsed as T);
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

interface AtlasContextValue {
  data: AtlasDataset | null;
  loading: boolean;
  error: string | null;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  mode: GameMode;
  setMode: (mode: GameMode) => void;
  hideSpoilers: boolean;
  toggleSpoilers: () => void;
  revealedSpoilers: Set<string>;
  revealSpoiler: (id: string) => void;
  tracker: TrackerState;
  setRunMeta: (patch: Partial<Pick<TrackerState, 'runName' | 'starter'>>) => void;
  toggleCapCleared: (capId: string) => void;
  toggleBossBeaten: (bossId: string) => void;
  toggleTmCollected: (tm: string) => void;
  toggleMegaCollected: (item: string) => void;
  setEncounterLog: (location: string, log: RouteEncounterLog | null) => void;
  setCalcTeam: (team: CalcMonSet[]) => void;
  randomizerMode: boolean;
  toggleRandomizerMode: () => void;
  importTracker: (json: string) => boolean;
  resetTracker: () => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
}

const AtlasContext = createContext<AtlasContextValue | null>(null);

export const AtlasProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AtlasDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    readStorage<'dark' | 'light'>(
      STORAGE_KEYS.theme,
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark',
      (v) => (v === 'light' ? 'light' : 'dark'),
    ),
  );
  const [mode, setModeState] = useState<GameMode>(() =>
    readStorage<GameMode>(STORAGE_KEYS.mode, 'default', (v) =>
      typeof v === 'string' && VALID_MODES.has(v as GameMode) ? (v as GameMode) : 'default',
    ),
  );
  const [hideSpoilers, setHideSpoilers] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.spoilers, true, (v) => (typeof v === 'boolean' ? v : true)),
  );
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(() => new Set());
  const [tracker, setTracker] = useState<TrackerState>(() =>
    readStorage<TrackerState>(STORAGE_KEYS.tracker, { ...DEFAULT_TRACKER }, sanitizeTracker),
  );
  const [randomizerMode, setRandomizerMode] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.randomizer, false, (v) => (typeof v === 'boolean' ? v : false)),
  );
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    loadAtlasData()
      .then((ds) => {
        setData(ds);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    writeStorage(STORAGE_KEYS.theme, theme);
  }, [theme]);

  useEffect(() => writeStorage(STORAGE_KEYS.mode, mode), [mode]);
  useEffect(() => writeStorage(STORAGE_KEYS.spoilers, hideSpoilers), [hideSpoilers]);
  useEffect(() => writeStorage(STORAGE_KEYS.tracker, tracker), [tracker]);
  useEffect(() => writeStorage(STORAGE_KEYS.randomizer, randomizerMode), [randomizerMode]);

  // Cross-tab storage sync
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as unknown;
        if (e.key === STORAGE_KEYS.theme) setTheme(parsed === 'light' ? 'light' : 'dark');
        else if (e.key === STORAGE_KEYS.mode && typeof parsed === 'string' && VALID_MODES.has(parsed as GameMode)) {
          setModeState(parsed as GameMode);
        } else if (e.key === STORAGE_KEYS.spoilers && typeof parsed === 'boolean') {
          setHideSpoilers(parsed);
        } else if (e.key === STORAGE_KEYS.randomizer && typeof parsed === 'boolean') {
          setRandomizerMode(parsed);
        } else if (e.key === STORAGE_KEYS.tracker) {
          setTracker(sanitizeTracker(parsed));
        }
      } catch {
        // Ignore malformed external updates
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Global Ctrl+K / / shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen]);

  const toggleTheme = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);
  const setMode = useCallback((m: GameMode) => setModeState(m), []);
  const toggleSpoilers = useCallback(() => {
    setHideSpoilers((prev) => {
      const next = !prev;
      if (next) setRevealedSpoilers(new Set());
      return next;
    });
  }, []);
  const revealSpoiler = useCallback((id: string) => {
    setRevealedSpoilers((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const toggleListItem = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const setRunMeta = useCallback((patch: Partial<Pick<TrackerState, 'runName' | 'starter'>>) => {
    setTracker((t) => ({ ...t, ...patch }));
  }, []);

  const toggleCapCleared = useCallback((capId: string) => {
    setTracker((t) => ({ ...t, capsCleared: toggleListItem(t.capsCleared, capId) }));
  }, []);

  const toggleBossBeaten = useCallback((bossId: string) => {
    setTracker((t) => ({ ...t, bossesBeaten: toggleListItem(t.bossesBeaten, bossId) }));
  }, []);

  const toggleTmCollected = useCallback((tm: string) => {
    setTracker((t) => ({ ...t, tmsCollected: toggleListItem(t.tmsCollected, tm) }));
  }, []);

  const toggleMegaCollected = useCallback((item: string) => {
    setTracker((t) => ({ ...t, megaStonesCollected: toggleListItem(t.megaStonesCollected, item) }));
  }, []);

  const setEncounterLog = useCallback((location: string, log: RouteEncounterLog | null) => {
    setTracker((t) => {
      const next = { ...t.encounters };
      if (log === null) delete next[location];
      else next[location] = log;
      return { ...t, encounters: next };
    });
  }, []);

  const setCalcTeam = useCallback((team: CalcMonSet[]) => {
    setTracker((t) => ({ ...t, calcTeam: team }));
  }, []);

  const toggleRandomizerMode = useCallback(() => {
    setRandomizerMode((v) => !v);
  }, []);

  const importTracker = useCallback((json: string) => {
    try {
      const parsed = JSON.parse(json) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
      setTracker(sanitizeTracker(parsed));
      return true;
    } catch {
      return false;
    }
  }, []);

  const resetTracker = useCallback(() => setTracker({ ...DEFAULT_TRACKER }), []);

  return (
    <AtlasContext.Provider
      value={{
        data,
        loading,
        error,
        theme,
        toggleTheme,
        mode,
        setMode,
        hideSpoilers,
        toggleSpoilers,
        revealedSpoilers,
        revealSpoiler,
        tracker,
        setRunMeta,
        toggleCapCleared,
        toggleBossBeaten,
        toggleTmCollected,
        toggleMegaCollected,
        setEncounterLog,
        setCalcTeam,
        randomizerMode,
        toggleRandomizerMode,
        importTracker,
        resetTracker,
        searchOpen,
        setSearchOpen,
      }}
    >
      {children}
    </AtlasContext.Provider>
  );
};

export function useAtlas() {
  const ctx = useContext(AtlasContext);
  if (!ctx) throw new Error('useAtlas must be used inside AtlasProvider');
  return ctx;
}
