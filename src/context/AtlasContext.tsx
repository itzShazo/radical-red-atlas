import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { AtlasDataset, GameMode } from '../types';
import { loadAtlasData } from '../lib/data';

export type EncounterStatus = 'caught' | 'alive' | 'boxed' | 'dead' | 'missed';

export interface RouteEncounterLog {
  pokemon: string;
  speciesId?: number;
  nickname?: string;
  status: EncounterStatus;
  shiny?: boolean;
}

export interface TrackerState {
  runName: string;
  starter: string;
  capsCleared: string[]; // levelCap IDs
  bossesBeaten: string[]; // boss IDs
  tmsCollected: string[]; // TM labels e.g. "TM001"
  megaStonesCollected: string[];
  encounters: Record<string, RouteEncounterLog>; // locationName -> log
}

const DEFAULT_TRACKER: TrackerState = {
  runName: 'My Radical Red Run',
  starter: '',
  capsCleared: [],
  bossesBeaten: [],
  tmsCollected: [],
  megaStonesCollected: [],
  encounters: {},
};

const STORAGE_KEYS = {
  theme: 'rr-atlas-theme',
  mode: 'rr-atlas-mode',
  spoilers: 'rr-atlas-hide-spoilers',
  tracker: 'rr-atlas-tracker',
};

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
  importTracker: (json: string) => boolean;
  resetTracker: () => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
}

const AtlasContext = createContext<AtlasContextValue | null>(null);

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const AtlasProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AtlasDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => readStorage(STORAGE_KEYS.theme, 'dark'));
  const [mode, setModeState] = useState<GameMode>(() => readStorage(STORAGE_KEYS.mode, 'default'));
  const [hideSpoilers, setHideSpoilers] = useState<boolean>(() => readStorage(STORAGE_KEYS.spoilers, true));
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(() => new Set());
  const [tracker, setTracker] = useState<TrackerState>(() => ({
    ...DEFAULT_TRACKER,
    ...readStorage<Partial<TrackerState>>(STORAGE_KEYS.tracker, {}),
  }));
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
    localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
  }, [theme]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.mode, JSON.stringify(mode));
  }, [mode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.spoilers, JSON.stringify(hideSpoilers));
  }, [hideSpoilers]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.tracker, JSON.stringify(tracker));
  }, [tracker]);

  // Global Ctrl+K / / shortcut for command palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (!typing && e.key === '/') {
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
  const toggleSpoilers = useCallback(() => setHideSpoilers((v) => !v), []);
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

  const importTracker = useCallback((json: string) => {
    try {
      const parsed = JSON.parse(json) as Partial<TrackerState>;
      setTracker({ ...DEFAULT_TRACKER, ...parsed });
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
