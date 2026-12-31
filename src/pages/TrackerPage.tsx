import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpCircle,
  Box,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Download,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Skull,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAtlas, type EncounterStatus, type RouteEncounterLog } from '../context/AtlasContext';
import type { CalcStats, SpeciesEntry } from '../types';
import { getCrossRefs } from '../lib/data';
import {
  cn,
  compareLocations,
  getLevelCapForMode,
  isPostgameLocation,
  isSpecialMiscLocation,
  normalizeText,
  slugRoute,
} from '../lib/utils';
import { DEFAULT_EVS, DEFAULT_IVS, NATURES } from '../lib/pokepaste';
import { ItemSprite, ModePill, PokemonSprite, TypeBadge } from '../components/ui';
import { AbilityPicker, MovePicker } from '../components/SetEditorDropdowns';

const NATURE_MODS: Record<string, { plus?: keyof CalcStats; minus?: keyof CalcStats }> = {
  Lonely: { plus: 'atk', minus: 'def' }, Brave: { plus: 'atk', minus: 'spe' },
  Adamant: { plus: 'atk', minus: 'spa' }, Naughty: { plus: 'atk', minus: 'spd' },
  Bold: { plus: 'def', minus: 'atk' }, Relaxed: { plus: 'def', minus: 'spe' },
  Impish: { plus: 'def', minus: 'spa' }, Lax: { plus: 'def', minus: 'spd' },
  Timid: { plus: 'spe', minus: 'atk' }, Hasty: { plus: 'spe', minus: 'def' },
  Jolly: { plus: 'spe', minus: 'spa' }, Naive: { plus: 'spe', minus: 'spd' },
  Modest: { plus: 'spa', minus: 'atk' }, Mild: { plus: 'spa', minus: 'def' },
  Quiet: { plus: 'spa', minus: 'spe' }, Rash: { plus: 'spa', minus: 'spd' },
  Calm: { plus: 'spd', minus: 'atk' }, Gentle: { plus: 'spd', minus: 'def' },
  Sassy: { plus: 'spd', minus: 'spe' }, Careful: { plus: 'spd', minus: 'spa' },
};

function computeLocalStats(sp: SpeciesEntry, level: number, nature: string, ivs: CalcStats, evs: CalcStats): CalcStats {
  // pokedex stats order is [HP, Atk, Def, Spe, SpA, SpD]
  const bs: CalcStats = { hp: sp.stats[0], atk: sp.stats[1], def: sp.stats[2], spe: sp.stats[3], spa: sp.stats[4], spd: sp.stats[5] };
  const mod = NATURE_MODS[nature] || {};
  const calc = (k: keyof CalcStats) => {
    if (k === 'hp') {
      if (bs.hp === 1) return 1; // Shedinja
      return Math.floor(((2 * bs.hp + ivs.hp + Math.floor(evs.hp / 4)) * level) / 100) + level + 10;
    }
    const base = Math.floor(((2 * bs[k] + ivs[k] + Math.floor(evs[k] / 4)) * level) / 100) + 5;
    const mult = mod.plus === k ? 1.1 : mod.minus === k ? 0.9 : 1;
    return Math.floor(base * mult);
  };
  return { hp: calc('hp'), atk: calc('atk'), def: calc('def'), spa: calc('spa'), spd: calc('spd'), spe: calc('spe') };
}

type TrackerTab = 'caps' | 'bosses' | 'encounters' | 'tms' | 'megas';
type EncounterBucket = 'all' | 'party' | 'boxed' | 'dead' | 'missed';

const STAT_KEYS: { key: keyof CalcStats; label: string }[] = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: 'Atk' },
  { key: 'def', label: 'Def' },
  { key: 'spa', label: 'SpA' },
  { key: 'spd', label: 'SpD' },
  { key: 'spe', label: 'Spe' },
];

function getBucket(status: EncounterStatus): Exclude<EncounterBucket, 'all'> {
  if (status === 'party' || status === 'alive' || status === 'caught') return 'party';
  if (status === 'boxed') return 'boxed';
  if (status === 'dead') return 'dead';
  return 'missed';
}

function normalizeStatusDisplay(status: EncounterStatus): string {
  if (status === 'party') return 'Party';
  if (status === 'alive' || status === 'caught') return 'Party / Alive';
  if (status === 'boxed') return 'Box';
  if (status === 'dead') return 'Dead';
  return 'Missed';
}

const STATUS_BADGE_CLS: Record<EncounterStatus, string> = {
  party: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/40',
  caught: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  alive: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  boxed: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  dead: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30',
  missed: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
};

const STATUS_DOT_CLS: Record<EncounterStatus, string> = {
  party: 'bg-[var(--accent)]',
  caught: 'bg-emerald-500',
  alive: 'bg-emerald-500',
  boxed: 'bg-sky-500',
  dead: 'bg-red-500',
  missed: 'bg-slate-400',
};

export const TrackerPage: React.FC = () => {
  const {
    data,
    mode,
    tracker,
    setRunMeta,
    toggleCapCleared,
    toggleBossBeaten,
    toggleTmCollected,
    toggleMegaCollected,
    setEncounterLog,
    randomizerMode,
    toggleRandomizerMode,
    importTracker,
    resetTracker,
  } = useAtlas();
  const fileRef = useRef<HTMLInputElement>(null);
  const locMenuRef = useRef<HTMLDivElement>(null);
  const monMenuRef = useRef<HTMLDivElement>(null);
  const starterMenuRef = useRef<HTMLDivElement>(null);

  const [tab, setTab] = useState<TrackerTab>('caps');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'done' | 'todo'>('all');
  const [msg, setMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  // Encounters bucket filter + expanded inline editor + branching evo menu
  const [encBucket, setEncBucket] = useState<EncounterBucket>('all');
  const [expandedLoc, setExpandedLoc] = useState<string | null>(null);
  const [evoMenuLoc, setEvoMenuLoc] = useState<string | null>(null);

  // Starter dropdown state
  const [starterOpen, setStarterOpen] = useState(false);
  const [starterQuery, setStarterQuery] = useState('');

  // Encounter logger custom dropdown state
  const [newLoc, setNewLoc] = useState('');
  const [locOpen, setLocOpen] = useState(false);
  const [locQuery, setLocQuery] = useState('');
  const [newMon, setNewMon] = useState('');
  const [monOpen, setMonOpen] = useState(false);
  const [monQuery, setMonQuery] = useState('');
  const [newNick, setNewNick] = useState('');
  const [newStatus, setNewStatus] = useState<EncounterStatus>('party');
  const [newShiny, setNewShiny] = useState(false);

  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  // Close custom dropdowns on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (locMenuRef.current && !locMenuRef.current.contains(e.target as Node)) setLocOpen(false);
      if (monMenuRef.current && !monMenuRef.current.contains(e.target as Node)) setMonOpen(false);
      if (starterMenuRef.current && !starterMenuRef.current.contains(e.target as Node)) setStarterOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Build sorted locations list grouped Main Game / Postgame / Special
  const mainLocations = useMemo(
    () => (refs ? refs.locationsList.filter((l) => !isPostgameLocation(l.name) && !isSpecialMiscLocation(l.name)) : []),
    [refs],
  );
  const postgameLocations = useMemo(
    () => (refs ? refs.locationsList.filter((l) => isPostgameLocation(l.name)) : []),
    [refs],
  );
  const miscLocations = useMemo(
    () => (refs ? refs.locationsList.filter((l) => isSpecialMiscLocation(l.name)) : []),
    [refs],
  );

  // Find next unlogged encounter location in game-path order
  const nextUnloggedLoc = useMemo(() => {
    if (!refs) return '';
    const candidate = mainLocations.find((l) => !tracker.encounters[l.name])
      || postgameLocations.find((l) => !tracker.encounters[l.name])
      || refs.locationsList[0];
    return candidate?.name || '';
  }, [refs, mainLocations, postgameLocations, tracker.encounters]);

  // Auto-select next unlogged location when opening Encounters tab if none chosen
  useEffect(() => {
    if (tab === 'encounters' && !newLoc && nextUnloggedLoc) {
      setNewLoc(nextUnloggedLoc);
    }
  }, [tab, newLoc, nextUnloggedLoc]);

  // Encounters available specifically at the chosen location
  const routeEncounters = useMemo(() => {
    if (!data || !newLoc) return [];
    const raw = data.locations.filter((e) => e.location === newLoc);
    const byMon = new Map<string, { pokemon: string; speciesId?: number; methods: string[]; times: string[]; levels: string[]; rarities: string[] }>();
    for (const enc of raw) {
      const key = enc.pokemon.toLowerCase();
      const existing = byMon.get(key);
      if (!existing) {
        byMon.set(key, {
          pokemon: enc.pokemon,
          speciesId: enc.speciesId,
          methods: [enc.method],
          times: enc.time && enc.time !== 'All' ? [enc.time] : [],
          levels: enc.level ? [enc.level] : [],
          rarities: enc.rarity ? [enc.rarity] : [],
        });
      } else {
        if (!existing.methods.includes(enc.method)) existing.methods.push(enc.method);
        if (enc.time && enc.time !== 'All' && !existing.times.includes(enc.time)) existing.times.push(enc.time);
        if (enc.level && !existing.levels.includes(enc.level)) existing.levels.push(enc.level);
        if (enc.rarity && !existing.rarities.includes(enc.rarity)) existing.rarities.push(enc.rarity);
      }
    }
    return Array.from(byMon.values());
  }, [data, newLoc]);

  if (!data || !refs) return null;

  const activeBossMode = mode === 'hardcore' ? 'hardcore' : 'default';
  const modeBosses = data.bosses.filter((b) => b.mode === activeBossMode);
  const totalCaps = data.guides.levelCaps.length;
  const totalBosses = modeBosses.length;
  const totalTms = data.itemsGuide.tms.length;
  const totalMegas = data.itemsGuide.megaStones.length;

  const encounterEntries = Object.entries(tracker.encounters).sort(([a], [b]) => compareLocations(a, b));
  const partyEntries = encounterEntries.filter(([, e]) => getBucket(e.status) === 'party');
  const boxedEntries = encounterEntries.filter(([, e]) => getBucket(e.status) === 'boxed');
  const deadEntries = encounterEntries.filter(([, e]) => getBucket(e.status) === 'dead');
  const missedEntries = encounterEntries.filter(([, e]) => getBucket(e.status) === 'missed');
  const visibleEncounters =
    encBucket === 'party'
      ? partyEntries
      : encBucket === 'boxed'
        ? boxedEntries
        : encBucket === 'dead'
          ? deadEntries
          : encBucket === 'missed'
            ? missedEntries
            : encounterEntries;

  const q = normalizeText(search);

  const showMsg = (text: string, kind: 'success' | 'error') => {
    setMsg({ text, kind });
    window.setTimeout(() => setMsg(null), 2600);
  };

  const matchSpecies = (name: string): SpeciesEntry | undefined => {
    const n = normalizeText(name);
    if (!n) return undefined;
    return data.species.find(
      (s) =>
        normalizeText(s.displayName) === n ||
        normalizeText(s.key) === n ||
        normalizeText(s.name) === n,
    );
  };

  // Pick starter -> saves starter metadata AND auto-logs in Pallet Town with isStarter tag!
  const handleSelectStarter = (speciesName: string) => {
    const trimmed = speciesName.trim();
    setRunMeta({ starter: trimmed });
    if (!trimmed) return;
    const sp = matchSpecies(trimmed);
    const defaultAbility = sp && sp.abilities.length > 0 ? data.abilitiesById[sp.abilities[0].id]?.name : undefined;
    const prevPallet = tracker.encounters['Pallet Town'];
    setEncounterLog('Pallet Town', {
      ...(prevPallet?.isStarter ? prevPallet : {}),
      pokemon: sp ? sp.displayName : trimmed,
      speciesId: sp?.id,
      nickname: prevPallet?.isStarter ? prevPallet.nickname : undefined,
      status: prevPallet?.isStarter ? prevPallet.status : 'party',
      isStarter: true,
      level: prevPallet?.isStarter ? prevPallet.level ?? 5 : 5,
      nature: prevPallet?.isStarter ? prevPallet.nature ?? 'Serious' : 'Serious',
      ability: prevPallet?.isStarter ? prevPallet.ability ?? defaultAbility : defaultAbility,
      ivs: prevPallet?.isStarter ? prevPallet.ivs ?? { ...DEFAULT_IVS } : { ...DEFAULT_IVS },
      evs: prevPallet?.isStarter ? prevPallet.evs ?? { ...DEFAULT_EVS } : { ...DEFAULT_EVS },
    });
    setStarterOpen(false);
    setStarterQuery('');
    showMsg(`Starter set to ${sp ? sp.displayName : trimmed} — added to Pallet Town in Encounters!`, 'success');
  };

  const handleJumpNextUnlogged = () => {
    const all = [...mainLocations, ...postgameLocations, ...miscLocations];
    if (!all.length) return;
    const curIdx = all.findIndex((l) => l.name === newLoc);
    // Search forward from current location first, then wrap
    const forward = all.slice(curIdx + 1).find((l) => !tracker.encounters[l.name]);
    const wrapped = all.find((l) => !tracker.encounters[l.name]);
    const target = forward || wrapped;
    if (target) {
      setNewLoc(target.name);
      setNewMon('');
      setMonQuery('');
      setLocOpen(false);
      showMsg(`Jumped to ${target.name}`, 'success');
    } else {
      showMsg('Every location is already logged!', 'success');
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(tracker, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tracker.runName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'radical-red-run'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (file?: File | null) => {
    if (!file) return;
    file
      .text()
      .then((txt) => {
        const ok = importTracker(txt);
        showMsg(ok ? 'Run imported successfully!' : 'Invalid tracker JSON file.', ok ? 'success' : 'error');
      })
      .catch(() => showMsg('Failed to read file.', 'error'));
  };

  const handleAddEncounter = (e: React.FormEvent) => {
    e.preventDefault();
    const loc = newLoc.trim();
    const mon = newMon.trim();
    if (!loc || !mon) return;
    const matchSp = matchSpecies(mon);
    const defaultAbility =
      matchSp && matchSp.abilities.length > 0 ? data.abilitiesById[matchSp.abilities[0].id]?.name : undefined;
    const encLevelMatch = data.locations.find(
      (x) => x.location === loc && normalizeText(x.pokemon) === normalizeText(mon) && x.level,
    );
    const parsedLv = encLevelMatch?.level ? parseInt(encLevelMatch.level.split('-')[0], 10) : undefined;

    setEncounterLog(loc, {
      pokemon: matchSp ? matchSp.displayName : mon,
      speciesId: matchSp?.id,
      nickname: newNick.trim() || undefined,
      status: newStatus,
      shiny: newShiny || undefined,
      level: parsedLv && Number.isFinite(parsedLv) ? parsedLv : undefined,
      nature: 'Serious',
      ability: defaultAbility,
      ivs: { ...DEFAULT_IVS },
      evs: { ...DEFAULT_EVS },
    });

    // Advance cleanly to next unlogged location!
    const all = [...mainLocations, ...postgameLocations];
    const curIdx = all.findIndex((l) => l.name === loc);
    const next = all.slice(curIdx + 1).find((l) => !tracker.encounters[l.name] && l.name !== loc);
    setNewMon('');
    setMonQuery('');
    setNewNick('');
    setNewShiny(false);
    if (next) setNewLoc(next.name);
    showMsg(`Logged ${matchSp ? matchSp.displayName : mon} at ${loc}${next ? ` → next: ${next.name}` : ''}`, 'success');
  };

  const summaryCards: { id: TrackerTab; label: string; val: string; pct: number; color: string }[] = [
    { id: 'caps', label: 'Level Caps', val: `${tracker.capsCleared.length}/${totalCaps}`, pct: (tracker.capsCleared.length / Math.max(1, totalCaps)) * 100, color: 'bg-[var(--accent)]' },
    { id: 'bosses', label: 'Bosses Beaten', val: `${tracker.bossesBeaten.length}/${totalBosses}`, pct: (tracker.bossesBeaten.length / Math.max(1, totalBosses)) * 100, color: 'bg-amber-500' },
    { id: 'tms', label: 'TMs & HMs', val: `${tracker.tmsCollected.length}/${totalTms}`, pct: (tracker.tmsCollected.length / Math.max(1, totalTms)) * 100, color: 'bg-sky-500' },
    { id: 'megas', label: 'Mega Stones', val: `${tracker.megaStonesCollected.length}/${totalMegas}`, pct: (tracker.megaStonesCollected.length / Math.max(1, totalMegas)) * 100, color: 'bg-emerald-500' },
  ];

  const switchTab = (next: TrackerTab) => {
    setTab(next);
    setSearch('');
    setFilterMode('all');
  };

  const starterSpecies = tracker.starter ? matchSpecies(tracker.starter) : undefined;
  const starterChoices = data.species.filter((s) => {
    if (s.isMega) return false;
    const sq = normalizeText(starterQuery);
    if (!sq) return true;
    return normalizeText(s.displayName).includes(sq) || normalizeText(s.key).includes(sq);
  }).slice(0, 60);

  const lq = normalizeText(locQuery);
  const filterLocs = (list: typeof mainLocations) =>
    !lq ? list : list.filter((l) => normalizeText(l.name).includes(lq));

  const mq = normalizeText(monQuery);
  const filteredRouteMons = !mq
    ? routeEncounters
    : routeEncounters.filter((e) => normalizeText(e.pokemon).includes(mq) || e.methods.some((m) => normalizeText(m).includes(mq)));
  const filteredAllMons = data.species
    .filter((s) => !s.isMega && (!mq || normalizeText(s.displayName).includes(mq) || normalizeText(s.key).includes(mq)))
    .slice(0, 80);

  const renderLocOption = (l: typeof mainLocations[number], isPost = false) => {
    const logged = tracker.encounters[l.name];
    const selected = l.name === newLoc;
    return (
      <button
        key={l.name}
        type="button"
        onClick={() => {
          setNewLoc(l.name);
          setNewMon('');
          setMonQuery('');
          setLocOpen(false);
          setLocQuery('');
        }}
        className={cn(
          'w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition cursor-pointer',
          selected
            ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-bold'
            : 'hover:bg-[var(--bg-surface-2)] text-[var(--text-primary)]',
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn('w-2 h-2 rounded-full shrink-0', logged ? STATUS_DOT_CLS[logged.status] : 'bg-slate-400/35')} />
          <span className="truncate font-medium">{l.name}</span>
          {isPost && (
            <span className="text-[9px] font-bold uppercase px-1 py-0.5 rounded bg-purple-500/15 text-purple-600 dark:text-purple-300 shrink-0">
              Post
            </span>
          )}
        </div>
        <span className="shrink-0 text-[10px] font-mono-num text-[var(--text-muted)]">
          {logged ? (
            <span className="font-semibold text-[var(--text-secondary)]">{logged.pokemon}</span>
          ) : (
            `${l.encounters.length}`
          )}
        </span>
      </button>
    );
  };

  const renderEncounterCard = (loc: string, log: RouteEncounterLog) => {
    const sp = log.speciesId != null ? data.speciesById[log.speciesId] : matchSpecies(log.pokemon);
    const isExp = expandedLoc === loc;
    const moves = log.moves ?? ['', '', '', ''];
    const ivs = log.ivs ?? { ...DEFAULT_IVS };
    const evs = log.evs ?? { ...DEFAULT_EVS };
    const lv = log.level ?? 50;
    const nature = log.nature ?? 'Serious';
    const computedStats = sp ? computeLocalStats(sp, lv, nature, ivs, evs) : null;

    const patchLog = (patch: Partial<RouteEncounterLog>) => {
      setEncounterLog(loc, { ...log, ...patch });
    };

    const setMoveAt = (idx: number, val: string) => {
      const next = [...moves];
      while (next.length < 4) next.push('');
      next[idx] = val;
      patchLog({ moves: next.slice(0, 4) });
    };

    const updateStat = (kind: 'ivs' | 'evs', k: keyof CalcStats, rawVal: string) => {
      const max = kind === 'ivs' ? 31 : 252;
      const num = Math.max(0, Math.min(max, Number(rawVal) || 0));
      const base = kind === 'ivs' ? { ...ivs } : { ...evs };
      base[k] = num;
      patchLog({ [kind]: base });
    };

    const validEvos = sp
      ? sp.evolutions
          .map((ev) => ({ ev, target: data.speciesById[ev.targetId] }))
          .filter((x): x is { ev: typeof sp.evolutions[number]; target: SpeciesEntry } => Boolean(x.target && !x.target.isMega))
      : [];
    const canUndoEvo = Boolean(log.evoHistory && log.evoHistory.length > 0);

    const handleEvolve = (target: SpeciesEntry) => {
      // Preserve matching ability slot if the current ability matches one of the pre-evo's abilities
      let nextAbility = log.ability;
      if (sp && log.ability) {
        const slotIdx = sp.abilities.findIndex(
          (a) => data.abilitiesById[a.id]?.name.toLowerCase() === log.ability?.toLowerCase(),
        );
        if (slotIdx !== -1) {
          const match = target.abilities[slotIdx] || target.abilities[0];
          if (match) nextAbility = data.abilitiesById[match.id]?.name || log.ability;
        }
      } else if (target.abilities[0]) {
        nextAbility = data.abilitiesById[target.abilities[0].id]?.name;
      }
      const nextHistory = [
        ...(log.evoHistory || []),
        { pokemon: log.pokemon, speciesId: log.speciesId, ability: log.ability },
      ].slice(-5);
      patchLog({
        pokemon: target.displayName,
        speciesId: target.id,
        ability: nextAbility,
        evoHistory: nextHistory,
      });
      setEvoMenuLoc(null);
      showMsg(`Evolved ${log.pokemon} → ${target.displayName}!`, 'success');
    };

    const handleUndoEvolve = () => {
      const hist = log.evoHistory || [];
      if (!hist.length) return;
      const prev = hist[hist.length - 1];
      const nextHistory = hist.slice(0, -1);
      patchLog({
        pokemon: prev.pokemon,
        speciesId: prev.speciesId,
        ability: prev.ability ?? log.ability,
        evoHistory: nextHistory.length ? nextHistory : undefined,
      });
      showMsg(`Reverted ${log.pokemon} → ${prev.pokemon}`, 'success');
    };

    return (
      <div
        key={loc}
        className={cn(
          'rounded-xl border transition',
          log.status === 'dead'
            ? 'border-red-500/30 bg-red-500/[0.03]'
            : log.status === 'party' || log.status === 'alive' || log.status === 'caught'
              ? 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
        )}
      >
        <div className="p-3 flex flex-wrap items-center justify-between gap-3">
          {/* Left: Sprite + Species + Tags + Location */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
              <PokemonSprite species={sp} alt={log.pokemon} size={42} />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {sp ? (
                  <Link to={`/pokedex/${sp.id}`} className="font-bold text-sm text-[var(--text-primary)] hover:text-[var(--accent)]">
                    {log.pokemon}
                  </Link>
                ) : (
                  <span className="font-bold text-sm text-[var(--text-primary)]">{log.pokemon}</span>
                )}
                {log.shiny && <span className="text-amber-500 text-xs font-bold" title="Shiny">★</span>}
                {log.isStarter && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/35">
                    Starter
                  </span>
                )}
                {log.level != null && (
                  <span className="font-mono-num text-[11px] font-bold text-[var(--text-muted)]">Lv.{log.level}</span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] flex-wrap">
                <Link to={`/locations/${slugRoute(loc)}`} className="text-[var(--accent)] font-semibold hover:underline inline-flex items-center gap-0.5">
                  <MapPin className="w-3 h-3" /> {loc}
                </Link>
                {log.ability && <span>· {log.ability}</span>}
                {log.nature && log.nature !== 'Serious' && <span>· {log.nature}</span>}
                {log.item && (
                  <span className="inline-flex items-center gap-1">
                    · <ItemSprite name={log.item} size={13} /> {log.item}
                  </span>
                )}
              </div>
              {sp && (
                <div className="flex gap-1 flex-wrap pt-0.5">
                  {sp.types.map((tid) => (
                    <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Nickname + Status Switcher + Evolve/Undo + Edit Stats + Delete */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              value={log.nickname || ''}
              onChange={(e) => patchLog({ nickname: e.target.value })}
              placeholder="Nickname..."
              aria-label={`Nickname for ${log.pokemon}`}
              className="px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs w-28"
            />
            <select
              value={log.status}
              onChange={(e) => patchLog({ status: e.target.value as EncounterStatus })}
              aria-label={`Status for ${log.pokemon}`}
              className={cn('px-2 py-1 rounded-lg border text-xs font-bold cursor-pointer', STATUS_BADGE_CLS[log.status])}
            >
              <option value="party">Party</option>
              <option value="boxed">Box</option>
              <option value="dead">Dead</option>
              <option value="missed">Missed</option>
              {(log.status === 'caught' || log.status === 'alive') && (
                <option value={log.status}>{log.status === 'caught' ? 'Caught (Active)' : 'Alive (Active)'}</option>
              )}
            </select>
            {validEvos.length === 1 && (
              <button
                type="button"
                onClick={() => handleEvolve(validEvos[0].target)}
                title={validEvos[0].ev.methodText || `Evolve into ${validEvos[0].target.displayName}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25 cursor-pointer transition whitespace-nowrap"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                Evolve → {validEvos[0].target.displayName}
              </button>
            )}
            {validEvos.length > 1 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setEvoMenuLoc(evoMenuLoc === loc ? null : loc)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25 cursor-pointer transition whitespace-nowrap"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  Evolve <ChevronDown className={cn('w-3 h-3 transition', evoMenuLoc === loc && 'rotate-180')} />
                </button>
                {evoMenuLoc === loc && (
                  <div className="absolute right-0 z-50 mt-1 w-60 surface rounded-xl shadow-2xl border border-[var(--border-strong)] overflow-hidden divide-y divide-[var(--border-subtle)]/50">
                    {validEvos.map(({ ev, target }) => (
                      <button
                        key={target.id}
                        type="button"
                        onClick={() => handleEvolve(target)}
                        className="w-full px-3 py-2 flex items-center gap-2 text-left hover:bg-[var(--bg-surface-2)] cursor-pointer text-xs"
                      >
                        <PokemonSprite species={target} alt={target.displayName} size={26} />
                        <div className="min-w-0">
                          <div className="font-bold text-[var(--text-primary)] truncate">{target.displayName}</div>
                          {ev.methodText && (
                            <div className="text-[10px] text-[var(--text-muted)] truncate">{ev.methodText}</div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {canUndoEvo && (
              <button
                type="button"
                onClick={handleUndoEvolve}
                title={`Undo evolution back to ${log.evoHistory![log.evoHistory!.length - 1].pokemon}`}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-semibold bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer transition whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" /> Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpandedLoc(isExp ? null : loc)}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition',
                isExp
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--accent)]',
              )}
            >
              Stats &amp; Moves
              <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', isExp && 'rotate-180')} />
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Remove ${log.pokemon} from ${loc}?`)) setEncounterLog(loc, null);
              }}
              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
              aria-label={`Remove ${log.pokemon} from ${loc}`}
              title="Remove encounter"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Expandable Full Set Editor */}
        {isExp && (
          <div className="p-4 pt-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <label className="space-y-1">
                <span className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">Level</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={log.level ?? 50}
                  onChange={(e) => patchLog({ level: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })}
                  className="w-full px-2 py-1.5 rounded-lg font-mono-num bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">Nature</span>
                <select
                  value={nature}
                  onChange={(e) => patchLog({ nature: e.target.value })}
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                >
                  {NATURES.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <div className="space-y-1">
                <span className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">Ability</span>
                <AbilityPicker
                  value={log.ability || ''}
                  species={sp}
                  data={data}
                  randomizerMode={randomizerMode}
                  onChange={(ab) => patchLog({ ability: ab })}
                />
              </div>
              <label className="space-y-1">
                <span className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">Held Item</span>
                <input
                  list="rr-items-datalist"
                  value={log.item || ''}
                  onChange={(e) => patchLog({ item: e.target.value })}
                  placeholder="None"
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                />
              </label>
              <div className="flex items-end gap-1.5">
                <label className="space-y-1 flex-1">
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">Gender</span>
                  <select
                    value={log.gender || ''}
                    onChange={(e) => patchLog({ gender: (e.target.value || undefined) as RouteEncounterLog['gender'] })}
                    className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                  >
                    <option value="">—</option>
                    <option value="M">M</option>
                    <option value="F">F</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => patchLog({ shiny: !log.shiny })}
                  title="Toggle Shiny"
                  className={cn(
                    'px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer',
                    log.shiny ? 'bg-amber-500/20 text-amber-500 border-amber-500/40' : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-subtle)]',
                  )}
                >
                  ★
                </button>
              </div>
            </div>

            {/* Moves */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Moves (4) — {randomizerMode ? 'All Moves (Randomizer)' : 'Level-Up → TM/HM → Egg → Tutor'}
                </span>
                <button
                  type="button"
                  onClick={toggleRandomizerMode}
                  className={cn(
                    'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer transition',
                    randomizerMode
                      ? 'bg-purple-500/20 text-purple-600 dark:text-purple-300 border-purple-500/40'
                      : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <Shuffle className="w-2.5 h-2.5" /> Randomizer: {randomizerMode ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {[0, 1, 2, 3].map((slot) => (
                  <MovePicker
                    key={slot}
                    value={moves[slot] || ''}
                    species={sp}
                    data={data}
                    randomizerMode={randomizerMode}
                    placeholder={`Move ${slot + 1}`}
                    onChange={(mv) => setMoveAt(slot, mv)}
                  />
                ))}
              </div>
            </div>

            {/* IVs / EVs / Live Computed Stats */}
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  IVs (0–31), EVs (0–252) &amp; Computed Stats
                </span>
                <button
                  type="button"
                  onClick={() => patchLog({ ivs: { ...DEFAULT_IVS }, evs: { ...DEFAULT_EVS } })}
                  className="text-[10px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Set Min Grind (31 IV / 0 EV)
                </button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {STAT_KEYS.map(({ key, label }) => (
                  <div key={key} className="surface-2 rounded-lg p-2 space-y-1 text-center">
                    <div className="text-[10px] font-bold text-[var(--text-secondary)]">{label}</div>
                    <div className="flex items-center gap-1 justify-center">
                      <span className="text-[9px] text-[var(--text-muted)] w-4">IV</span>
                      <input
                        type="number"
                        min={0}
                        max={31}
                        value={ivs[key]}
                        onChange={(e) => updateStat('ivs', key, e.target.value)}
                        className="w-12 px-1 py-0.5 rounded text-center font-mono-num bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px]"
                      />
                    </div>
                    <div className="flex items-center gap-1 justify-center">
                      <span className="text-[9px] text-[var(--text-muted)] w-4">EV</span>
                      <input
                        type="number"
                        min={0}
                        max={252}
                        value={evs[key]}
                        onChange={(e) => updateStat('evs', key, e.target.value)}
                        className="w-12 px-1 py-0.5 rounded text-center font-mono-num bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px]"
                      />
                    </div>
                    {computedStats && (
                      <div className="font-mono-num text-[11px] font-extrabold text-[var(--accent)] pt-0.5 border-t border-[var(--border-subtle)]">
                        {computedStats[key]}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-[var(--text-muted)]">
                Synced automatically with the <strong>Battle &amp; AI Calc</strong> → <em>Import → Pull from Run Tracker</em>.
              </span>
              <Link
                to="/calc"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent)] hover:underline"
              >
                <Calculator className="w-3.5 h-3.5" /> Open Battle Calc
              </Link>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Run / Nuzlocke Tracker</h1>
            <ModePill mode={mode} />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Saved automatically in your browser&rsquo;s <code className="font-mono-num">localStorage</code>. Export JSON anytime for backup.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold surface hover:border-[var(--border-strong)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold surface hover:border-[var(--border-strong)] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              handleImport(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Reset all run tracker data?')) resetTracker();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500/20 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={cn(
            'px-4 py-2.5 rounded-xl border text-xs font-semibold',
            msg.kind === 'error'
              ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-400'
              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
          )}
        >
          {msg.text}
        </div>
      )}

      {/* Run Meta + Clickable Interactive Stat Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="surface rounded-2xl p-5 space-y-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Run Name</span>
            <input
              value={tracker.runName}
              onChange={(e) => setRunMeta({ runName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm font-semibold outline-none focus:border-[var(--accent)]"
            />
          </label>

          {/* Starter Chosen — searchable dropdown that auto-adds to Encounters! */}
          <div className="space-y-1 relative" ref={starterMenuRef}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Starter Chosen</span>
              {tracker.starter && (
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">Auto-logged @ Pallet Town</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setStarterOpen((v) => !v)}
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-sm flex items-center justify-between gap-2 cursor-pointer transition"
            >
              <span className="flex items-center gap-2 min-w-0">
                {starterSpecies ? (
                  <PokemonSprite species={starterSpecies} alt={tracker.starter} size={24} />
                ) : (
                  <Sparkles className="w-4 h-4 text-[var(--text-muted)]" />
                )}
                <span className={cn('truncate font-semibold', !tracker.starter && 'text-[var(--text-muted)] font-normal')}>
                  {tracker.starter || 'Select starter...'}
                </span>
              </span>
              <ChevronDown className={cn('w-4 h-4 text-[var(--text-muted)] shrink-0 transition', starterOpen && 'rotate-180')} />
            </button>

            {starterOpen && (
              <div className="absolute z-40 left-0 right-0 mt-1 surface rounded-xl shadow-2xl border border-[var(--border-strong)] overflow-hidden">
                <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <input
                    autoFocus
                    value={starterQuery}
                    onChange={(e) => setStarterQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && starterQuery.trim()) {
                        e.preventDefault();
                        const top = starterChoices[0];
                        handleSelectStarter(top ? top.displayName : starterQuery.trim());
                      }
                    }}
                    placeholder="Search any starter..."
                    className="flex-1 bg-transparent text-xs outline-none text-[var(--text-primary)]"
                  />
                  {starterQuery && (
                    <button type="button" onClick={() => setStarterQuery('')} className="text-[var(--text-muted)] cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
                  {starterChoices.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelectStarter(s.displayName)}
                      className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-xs hover:bg-[var(--bg-surface-2)] cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        <PokemonSprite species={s} alt={s.displayName} size={26} />
                        {s.displayName}
                      </span>
                      <span className="flex gap-1">
                        {s.types.map((tid) => <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />)}
                      </span>
                    </button>
                  ))}
                  {starterQuery.trim() && starterChoices.length === 0 && (
                    <button
                      type="button"
                      onClick={() => handleSelectStarter(starterQuery.trim())}
                      className="w-full px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--bg-surface-2)] cursor-pointer text-left"
                    >
                      Use custom starter &ldquo;{starterQuery.trim()}&rdquo;
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {summaryCards.map((stat) => (
            <button
              key={stat.id}
              type="button"
              onClick={() => switchTab(stat.id)}
              className={cn(
                'surface rounded-2xl p-4 flex flex-col justify-between gap-2 text-left transition cursor-pointer',
                tab === stat.id ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/40' : 'hover:border-[var(--border-strong)]',
              )}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{stat.label}</div>
              <div className="font-mono-num text-xl sm:text-2xl font-extrabold">{stat.val}</div>
              <div className="h-1.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden w-full">
                <div className={`h-full rounded-full ${stat.color}`} style={{ width: `${Math.min(100, Math.round(stat.pct))}%` }} />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Checklist Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {([
          ['caps', `Level Caps (${tracker.capsCleared.length}/${totalCaps})`],
          ['encounters', `Encounters (${encounterEntries.length})`],
          ['bosses', `Bosses (${tracker.bossesBeaten.length})`],
          ['tms', `TMs & HMs (${tracker.tmsCollected.length}/${totalTms})`],
          ['megas', `Mega Stones (${tracker.megaStonesCollected.length}/${totalMegas})`],
        ] as [TrackerTab, string][]).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => switchTab(k)}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
              tab === k
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-2)]',
            )}
          >
            {lbl}
          </button>
        ))}
      </div>

      {(tab === 'bosses' || tab === 'tms' || tab === 'megas') && (
        <div className="surface rounded-xl p-3 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${tab}...`}
              aria-label={`Search ${tab}`}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--accent)]"
            />
          </div>
          {(['all', 'todo', 'done'] as const).map((fm) => (
            <button
              key={fm}
              type="button"
              onClick={() => setFilterMode(fm)}
              className={cn(
                'px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize border cursor-pointer',
                filterMode === fm
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
              )}
            >
              {fm === 'todo' ? 'Remaining' : fm === 'done' ? 'Completed' : 'All'}
            </button>
          ))}
        </div>
      )}

      {/* Level Caps Checklist */}
      {tab === 'caps' && (
        <section className="surface rounded-2xl p-5 space-y-3">
          <h2 className="font-bold text-base">Progression &amp; Level Cap Checklist</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {data.guides.levelCaps.map((c) => {
              const done = tracker.capsCleared.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleCapCleared(c.id)}
                  className={cn(
                    'flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition cursor-pointer',
                    done
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className={cn('w-4 h-4 shrink-0', done ? 'text-emerald-500' : 'text-[var(--text-muted)]')} />
                    <span className="text-xs font-semibold truncate">{c.milestone}</span>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[var(--accent)] shrink-0">
                    Lv. {getLevelCapForMode(c, mode)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Bosses Checklist */}
      {tab === 'bosses' && (
        <section className="surface rounded-2xl p-5 space-y-3">
          <h2 className="font-bold text-base capitalize">{activeBossMode} Mode Bosses</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {modeBosses
              .filter((b) => {
                const done = tracker.bossesBeaten.includes(b.id);
                if (filterMode === 'done' && !done) return false;
                if (filterMode === 'todo' && done) return false;
                if (q && !normalizeText(b.displayName).includes(q) && !normalizeText(b.category).includes(q)) return false;
                return true;
              })
              .map((b) => {
                const done = tracker.bossesBeaten.includes(b.id);
                return (
                  <div
                    key={b.id}
                    className={cn(
                      'flex items-center justify-between gap-2 p-3 rounded-xl border transition',
                      done ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)]',
                    )}
                  >
                    <div className="min-w-0">
                      <Link to={`/bosses/${b.id}`} className="font-bold text-xs text-[var(--text-primary)] hover:text-[var(--accent)] block truncate">
                        {b.displayName}
                      </Link>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {b.category}{b.subtitle ? ` · ${b.subtitle}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleBossBeaten(b.id)}
                      aria-label={`Toggle ${b.displayName} beaten`}
                      className={cn('p-1 rounded cursor-pointer shrink-0', done ? 'text-emerald-500' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]')}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* TMs Checklist */}
      {tab === 'tms' && (
        <section className="surface rounded-2xl p-5 space-y-3">
          <h2 className="font-bold text-base">TMs &amp; HMs Checklist</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {data.itemsGuide.tms
              .filter((tm) => {
                const got = tracker.tmsCollected.includes(tm.tm);
                if (filterMode === 'done' && !got) return false;
                if (filterMode === 'todo' && got) return false;
                if (q && !normalizeText(tm.tm).includes(q) && !normalizeText(tm.move).includes(q) && !normalizeText(tm.location).includes(q)) return false;
                return true;
              })
              .map((tm) => {
                const got = tracker.tmsCollected.includes(tm.tm);
                return (
                  <button
                    key={tm.tm}
                    type="button"
                    onClick={() => toggleTmCollected(tm.tm)}
                    className={cn(
                      'flex items-start justify-between gap-2 p-3 rounded-xl border text-left transition cursor-pointer',
                      got ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold">
                        <span className={cn('font-mono-num', tm.tm.startsWith('HM') ? 'text-sky-600 dark:text-sky-400' : 'text-[var(--accent)]')}>
                          {tm.tm}
                        </span>{' '}
                        {tm.move}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">{tm.location}</div>
                    </div>
                    <CheckCircle2 className={cn('w-4 h-4 shrink-0 mt-0.5', got ? 'text-emerald-500' : 'text-[var(--text-muted)]')} />
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Mega Stones Checklist */}
      {tab === 'megas' && (
        <section className="surface rounded-2xl p-5 space-y-3">
          <h2 className="font-bold text-base">Mega Stones Checklist</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {data.itemsGuide.megaStones
              .filter((ms) => {
                const got = tracker.megaStonesCollected.includes(ms.item);
                if (filterMode === 'done' && !got) return false;
                if (filterMode === 'todo' && got) return false;
                if (q && !normalizeText(ms.item).includes(q) && !normalizeText(ms.location).includes(q)) return false;
                return true;
              })
              .map((ms) => {
                const got = tracker.megaStonesCollected.includes(ms.item);
                return (
                  <button
                    key={ms.item}
                    type="button"
                    onClick={() => toggleMegaCollected(ms.item)}
                    className={cn(
                      'flex items-start justify-between gap-2 p-3 rounded-xl border text-left transition cursor-pointer',
                      got ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                    )}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <ItemSprite name={ms.item} size={18} />
                      <div className="min-w-0">
                        <div className="text-xs font-bold">{ms.item}</div>
                        <div className="text-[10px] text-[var(--text-muted)] line-clamp-2">{ms.location.replace(/\n/g, ' ')}</div>
                      </div>
                    </div>
                    <CheckCircle2 className={cn('w-4 h-4 shrink-0 mt-0.5', got ? 'text-emerald-500' : 'text-[var(--text-muted)]')} />
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Encounters Tab — Rich Dropdowns, Auto-Jump Next Unlogged, Party/Box/Dead Sorting & Full Stat/Move Editor */}
      {tab === 'encounters' && (
        <section className="surface rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-base">Route Encounters &amp; Team Manager</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Log catches in game-path order, sort into Party / Box / Dead, and edit moves, abilities, IVs &amp; EVs directly.
              </p>
            </div>
            <Link
              to="/calc"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30 hover:bg-[var(--accent)] hover:text-white transition"
            >
              <Calculator className="w-3.5 h-3.5" /> Calc vs Bosses
            </Link>
          </div>

          {/* Encounter Logger Form with Proper Dropdowns */}
          <form onSubmit={handleAddEncounter} className="surface-2 rounded-2xl p-4 space-y-3 border border-[var(--border-subtle)]">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" /> Log Encounter
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleJumpNextUnlogged}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[var(--accent)] cursor-pointer transition"
                >
                  Next unlogged <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleRandomizerMode();
                    setMonQuery('');
                  }}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition',
                    randomizerMode
                      ? 'bg-purple-500/20 text-purple-600 dark:text-purple-300 border-purple-500/40'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                  )}
                  title="Allow picking or typing any Pokémon (for Randomizer runs)"
                >
                  <Shuffle className="w-3 h-3" /> Randomizer: {randomizerMode ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              {/* Custom Location Dropdown */}
              <div className="md:col-span-4 space-y-1 relative" ref={locMenuRef}>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Location / Route</span>
                <button
                  type="button"
                  onClick={() => {
                    setLocOpen((v) => !v);
                    setMonOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs flex items-center justify-between gap-2 cursor-pointer text-left"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        'w-2 h-2 rounded-full shrink-0',
                        tracker.encounters[newLoc] ? STATUS_DOT_CLS[tracker.encounters[newLoc].status] : 'bg-slate-400/40',
                      )}
                    />
                    <span className={cn('truncate font-semibold', !newLoc && 'text-[var(--text-muted)] font-normal')}>
                      {newLoc || 'Select location...'}
                    </span>
                    {newLoc && isPostgameLocation(newLoc) && (
                      <span className="text-[9px] font-bold uppercase px-1 rounded bg-purple-500/15 text-purple-600 dark:text-purple-300 shrink-0">
                        Post
                      </span>
                    )}
                  </span>
                  <ChevronDown className={cn('w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition', locOpen && 'rotate-180')} />
                </button>

                {locOpen && (
                  <div className="absolute z-40 left-0 right-0 mt-1 surface rounded-xl shadow-2xl border border-[var(--border-strong)] overflow-hidden">
                    <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <input
                        autoFocus
                        value={locQuery}
                        onChange={(e) => setLocQuery(e.target.value)}
                        placeholder="Search routes, caves, islands..."
                        className="flex-1 bg-transparent text-xs outline-none"
                      />
                      {locQuery && (
                        <button type="button" onClick={() => setLocQuery('')} className="text-[var(--text-muted)] cursor-pointer">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                      {filterLocs(mainLocations).length > 0 && (
                        <>
                          <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] bg-[var(--bg-surface-2)] sticky top-0">
                            Main Story Path
                          </div>
                          {filterLocs(mainLocations).map((l) => renderLocOption(l, false))}
                        </>
                      )}
                      {filterLocs(postgameLocations).length > 0 && (
                        <>
                          <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-purple-600 dark:text-purple-300 bg-purple-500/10 sticky top-0">
                            Postgame Only (Sevii &amp; Secret Areas)
                          </div>
                          {filterLocs(postgameLocations).map((l) => renderLocOption(l, true))}
                        </>
                      )}
                      {filterLocs(miscLocations).length > 0 && (
                        <>
                          <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] bg-[var(--bg-surface-2)] sticky top-0">
                            Special &amp; Misc
                          </div>
                          {filterLocs(miscLocations).map((l) => renderLocOption(l, false))}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Custom Pokémon Dropdown (route-limited unless Randomizer is ON!) */}
              <div className="md:col-span-3 space-y-1 relative" ref={monMenuRef}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Pokémon {randomizerMode ? '(Any)' : `(${routeEncounters.length} on route)`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMonOpen((v) => !v);
                    setLocOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs flex items-center justify-between gap-2 cursor-pointer text-left"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {newMon && (
                      <PokemonSprite species={matchSpecies(newMon)} alt={newMon} size={20} />
                    )}
                    <span className={cn('truncate font-semibold', !newMon && 'text-[var(--text-muted)] font-normal')}>
                      {newMon || (randomizerMode ? 'Pick or type any...' : 'Select encounter...')}
                    </span>
                  </span>
                  <ChevronDown className={cn('w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition', monOpen && 'rotate-180')} />
                </button>

                {monOpen && (
                  <div className="absolute z-40 left-0 right-0 mt-1 surface rounded-xl shadow-2xl border border-[var(--border-strong)] overflow-hidden min-w-[260px]">
                    <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <input
                        autoFocus
                        value={monQuery}
                        onChange={(e) => setMonQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && randomizerMode && monQuery.trim()) {
                            e.preventDefault();
                            setNewMon(monQuery.trim());
                            setMonOpen(false);
                            setMonQuery('');
                          }
                        }}
                        placeholder={randomizerMode ? 'Type any Pokémon name...' : `Filter ${newLoc} encounters...`}
                        className="flex-1 bg-transparent text-xs outline-none"
                      />
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]/40">
                      {!randomizerMode ? (
                        filteredRouteMons.length > 0 ? (
                          filteredRouteMons.map((re) => {
                            const sp = re.speciesId != null ? data.speciesById[re.speciesId] : matchSpecies(re.pokemon);
                            return (
                              <button
                                key={re.pokemon}
                                type="button"
                                onClick={() => {
                                  setNewMon(re.pokemon);
                                  setMonOpen(false);
                                  setMonQuery('');
                                }}
                                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-2)] cursor-pointer text-xs"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <PokemonSprite species={sp} alt={re.pokemon} size={26} />
                                  <span className="min-w-0">
                                    <span className="font-bold block truncate">{re.pokemon}</span>
                                    <span className="text-[10px] text-[var(--text-muted)] block truncate">
                                      {re.methods.join(' / ')}
                                      {re.times.length > 0 ? ` · ${re.times.join('/')}` : ''}
                                      {re.levels.length > 0 ? ` · Lv.${re.levels[0]}` : ''}
                                    </span>
                                  </span>
                                </span>
                                {re.rarities.length > 0 && (
                                  <span className="font-mono-num text-[10px] text-[var(--text-muted)] shrink-0">{re.rarities[0]}</span>
                                )}
                              </button>
                            );
                          })
                        ) : (
                          <div className="p-3 text-center space-y-2 text-xs text-[var(--text-muted)]">
                            <div>No route encounters match.</div>
                            <button
                              type="button"
                              onClick={() => { if (!randomizerMode) toggleRandomizerMode(); }}
                              className="text-[var(--accent)] font-bold hover:underline cursor-pointer"
                            >
                              Switch to Randomizer mode to pick any Pokémon
                            </button>
                          </div>
                        )
                      ) : (
                        <>
                          {monQuery.trim() && (
                            <button
                              type="button"
                              onClick={() => {
                                setNewMon(monQuery.trim());
                                setMonOpen(false);
                                setMonQuery('');
                              }}
                              className="w-full px-3 py-2 text-xs font-bold text-[var(--accent)] hover:bg-[var(--bg-surface-2)] cursor-pointer text-left"
                            >
                              Use &ldquo;{monQuery.trim()}&rdquo;
                            </button>
                          )}
                          {filteredAllMons.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setNewMon(s.displayName);
                                setMonOpen(false);
                                setMonQuery('');
                              }}
                              className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-2)] cursor-pointer text-xs text-left"
                            >
                              <span className="flex items-center gap-2 font-semibold">
                                <PokemonSprite species={s} alt={s.displayName} size={24} />
                                {s.displayName}
                              </span>
                              <span className="flex gap-1">
                                {s.types.map((tid) => <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />)}
                              </span>
                            </button>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <label className="md:col-span-2 space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Nickname</span>
                <input
                  value={newNick}
                  onChange={(e) => setNewNick(e.target.value)}
                  placeholder="Optional..."
                  className="w-full px-2.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--accent)]"
                />
              </label>

              <div className="md:col-span-2 flex items-end gap-1.5">
                <label className="space-y-1 flex-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Sort To</span>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as EncounterStatus)}
                    className="w-full px-2 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold"
                  >
                    <option value="party">Party</option>
                    <option value="boxed">Box</option>
                    <option value="dead">Dead</option>
                    <option value="missed">Missed</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setNewShiny((s) => !s)}
                  title="Mark as shiny"
                  className={cn(
                    'px-2.5 py-2 rounded-lg border text-xs font-bold cursor-pointer',
                    newShiny ? 'bg-amber-500/20 text-amber-500 border-amber-500/40' : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)]',
                  )}
                >
                  ★
                </button>
              </div>

              <button
                type="submit"
                disabled={!newLoc || !newMon}
                className="md:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[var(--accent)] hover:opacity-90 disabled:opacity-40 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" /> Log
              </button>
            </div>
          </form>

          {/* Party / Box / Dead / Missed Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {([
              ['all', `All (${encounterEntries.length})`, MapPin],
              ['party', `Party (${partyEntries.length}${partyEntries.length <= 6 ? '/6' : ''})`, Users],
              ['boxed', `Box (${boxedEntries.length})`, Box],
              ['dead', `Dead (${deadEntries.length})`, Skull],
              ['missed', `Missed (${missedEntries.length})`, X],
            ] as [EncounterBucket, string, React.FC<{ className?: string }>][]).map(([k, lbl, Icon]) => (
              <button
                key={k}
                type="button"
                onClick={() => setEncBucket(k)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer',
                  encBucket === k
                    ? k === 'dead'
                      ? 'bg-red-500 text-white border-red-500'
                      : k === 'boxed'
                        ? 'bg-sky-500 text-white border-sky-500'
                        : 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                )}
              >
                <Icon className="w-3.5 h-3.5" /> {lbl}
              </button>
            ))}
            {partyEntries.length > 6 && (
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                Tip: move extras to Box so Party reflects your active 6!
              </span>
            )}
          </div>

          {visibleEncounters.length === 0 ? (
            <div className="surface-2 rounded-xl py-10 text-center text-xs text-[var(--text-muted)]">
              {encounterEntries.length === 0
                ? <>No encounters logged yet. Pick your <strong>Starter</strong> above or log a route encounter!</>
                : <>No Pokémon in <strong>{normalizeStatusDisplay(encBucket === 'all' ? 'party' : encBucket)}</strong> yet.</>}
            </div>
          ) : encBucket === 'all' ? (
            <div className="space-y-5">
              {([
                ['Party / Active', partyEntries, 'text-[var(--accent)]'],
                ['PC Box', boxedEntries, 'text-sky-600 dark:text-sky-400'],
                ['Graveyard (Dead)', deadEntries, 'text-red-500'],
                ['Missed Encounters', missedEntries, 'text-[var(--text-muted)]'],
              ] as [string, typeof encounterEntries, string][])
                .filter(([, list]) => list.length > 0)
                .map(([title, list, color]) => (
                  <div key={title} className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <h3 className={cn('text-xs font-extrabold uppercase tracking-wider', color)}>
                        {title} ({list.length})
                      </h3>
                      <span className="flex-1 h-px bg-[var(--border-subtle)]" />
                    </div>
                    <div className="space-y-2">
                      {list.map(([loc, log]) => renderEncounterCard(loc, log))}
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <div className="space-y-2">
              {visibleEncounters.map(([loc, log]) => renderEncounterCard(loc, log))}
            </div>
          )}
        </section>
      )}

      {/* Shared Datalist for Held Item Editor */}
      <datalist id="rr-items-datalist">
        {data.items.map((i) => <option key={i.id} value={i.name} />)}
      </datalist>
    </div>
  );
};
