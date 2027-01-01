import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Brain,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  ExternalLink,
  Gauge,
  Grid3x3,
  Info,
  Plus,
  RotateCcw,
  Shield,
  Shuffle,
  Sliders,
  Sparkles,
  Swords,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import type { CalcMonSet, CalcStats, SpeciesEntry } from '../types';
import {
  DEFAULT_FIELD,
  bossMonToCalcSet,
  calcSingleMove,
  computeMonStats,
  getEffectiveSpeed,
  getTypeName,
  isDynamicBossLevel,
  isGrounded,
  type FieldState,
  type MoveCalcResult,
} from '../lib/calcEngine';
import {
  NATURES,
  createCalcMonFromSpecies,
  parsePokepaste,
  resolveSpeciesByName,
  serializePokepaste,
} from '../lib/pokepaste';
import { analyzeMatchup, type ScoredMove } from '../lib/rrAi';
import { cn, getModeLabel, normalizeText } from '../lib/utils';
import { ItemSprite, ModePill, PokemonSprite, SplitBadge, TypeBadge } from '../components/ui';
import { AbilityPicker, MegaToggleBar, MovePicker } from '../components/SetEditorDropdowns';
import { DoublesCalcView } from '../components/DoublesCalcView';

const SAMPLE_PASTE = `Psyduck @ Mystic Water
Ability: Cloud Nine
Level: 16
Modest Nature
- Water Pulse
- Ice Beam
- Disable
- Protect

Corvisquire @ Berry Juice
Ability: Keen Eye
Level: 15
Jolly Nature
- Pluck
- Hone Claws
- Power Trip
- Roost`;

const STAT_KEYS: { key: keyof CalcStats; label: string }[] = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: 'Atk' },
  { key: 'def', label: 'Def' },
  { key: 'spa', label: 'SpA' },
  { key: 'spd', label: 'SpD' },
  { key: 'spe', label: 'Spe' },
];

const BOOST_KEYS: { key: keyof CalcStats; label: string }[] = [
  { key: 'atk', label: 'Atk' },
  { key: 'def', label: 'Def' },
  { key: 'spa', label: 'SpA' },
  { key: 'spd', label: 'SpD' },
  { key: 'spe', label: 'Spe' },
];

const STATUS_OPTS: { value: NonNullable<CalcMonSet['status']>; label: string }[] = [
  { value: '', label: 'Healthy' },
  { value: 'brn', label: 'BRN' },
  { value: 'par', label: 'PAR' },
  { value: 'psn', label: 'PSN' },
  { value: 'tox', label: 'TOX' },
  { value: 'slp', label: 'SLP' },
  { value: 'frz', label: 'FRZ' },
];

function getDamageBarColor(res: MoveCalcResult): string {
  if (res.isImmune || res.category === 'Status') return 'bg-slate-400/40';
  if (res.guaranteedOHKO) return 'bg-red-500';
  if (res.realCanOHKO) return 'bg-orange-500';
  if (res.is2HKO) return 'bg-amber-500';
  return 'bg-emerald-500';
}

interface NumericInputProps {
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
  className?: string;
  title?: string;
}

const NumericInput: React.FC<NumericInputProps> = ({ value, min, max, onCommit, className, title }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const prevRef = React.useRef<number>(value);

  const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n)));

  const handleFocus = () => {
    prevRef.current = value;
    setDraft(String(value));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);
    const trimmed = raw.trim();
    if (trimmed === '') return;
    if (/^-?\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
        onCommit(parsed);
      }
    }
  };

  const handleBlur = () => {
    const trimmed = (draft ?? '').trim();
    if (trimmed === '' || !Number.isFinite(Number(trimmed))) {
      onCommit(prevRef.current);
    } else {
      onCommit(clamp(Number(trimmed)));
    }
    setDraft(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      onCommit(prevRef.current);
      setDraft(null);
      e.currentTarget.blur();
    }
  };

  return (
    <input
      type="number"
      min={min}
      max={max}
      value={draft !== null ? draft : value}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={className}
      title={title}
    />
  );
};

export const CalcPage: React.FC = () => {
  const { bossId } = useParams<{ bossId?: string }>();
  const navigate = useNavigate();
  const { data, mode, tracker, setCalcTeam, randomizerMode, toggleRandomizerMode, hideSpoilers, revealedSpoilers, revealSpoiler } = useAtlas();

  const activeBossMode = mode === 'hardcore' ? 'hardcore' : 'default';
  const modeBosses = useMemo(
    () => (data ? data.bosses.filter((b) => b.mode === activeBossMode) : []),
    [data, activeBossMode],
  );

  // Determine selected boss
  const selectedBoss = useMemo(() => {
    if (!data) return undefined;
    if (bossId) {
      const exact = data.bosses.find((b) => b.id === bossId);
      if (exact) return exact;
    }
    return modeBosses[0] || data.bosses[0];
  }, [data, bossId, modeBosses]);

  const [bossSearch, setBossSearch] = useState('');
  const [minGrind, setMinGrind] = useState<boolean>(true);
  const [view, setView] = useState<'matchup' | 'matrix'>('matchup');
  const [showAiGuide, setShowAiGuide] = useState(false);
  const [showField, setShowField] = useState(false);
  const [showEvs, setShowEvs] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteMode, setPasteMode] = useState<'replace' | 'append'>('replace');
  const [includeBoxed, setIncludeBoxed] = useState(false);
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);
  const [copiedPaste, setCopiedPaste] = useState(false);

  const [activePlayerIdx, setActivePlayerIdx] = useState(0);
  const [playerSlot2Idx, setPlayerSlot2Idx] = useState(1);
  const [activeBossIdx, setActiveBossIdx] = useState(0);
  const [bossSlot2Idx, setBossSlot2Idx] = useState(1);
  const [bossOverrides, setBossOverrides] = useState<Record<number, Partial<CalcMonSet>>>({});
  const [playerBaseAbilities, setPlayerBaseAbilities] = useState<Record<string, string>>({});
  const [expandedMove, setExpandedMove] = useState<string | null>(null);
  const [switchViewMode, setSwitchViewMode] = useState<'actual' | 'theoretical'>('actual');
  const [field, setField] = useState<FieldState>(DEFAULT_FIELD);
  const [hcSwitchCounter, setHcSwitchCounter] = useState(0);

  // Reset boss slot overrides when changing boss
  const [lastBossId, setLastBossId] = useState<string | undefined>(selectedBoss?.id);
  if (selectedBoss?.id !== lastBossId) {
    setLastBossId(selectedBoss?.id);
    setActiveBossIdx(0);
    setBossSlot2Idx(1);
    setBossOverrides({});
    setExpandedMove(null);
    setHcSwitchCounter(0);
  }

  // Fallback demo team if user hasn't imported anything yet
  const effectiveTeam: CalcMonSet[] = useMemo(() => {
    if (tracker.calcTeam.length > 0) return tracker.calcTeam;
    if (!data) return [];
    return parsePokepaste(SAMPLE_PASTE, data, selectedBoss?.levelCap || 15);
  }, [tracker.calcTeam, data, selectedBoss?.levelCap]);

  const safePlayerIdx = Math.min(activePlayerIdx, Math.max(0, effectiveTeam.length - 1));
  const playerMon = effectiveTeam[safePlayerIdx];

  const playerMaxLevel = useMemo(
    () => (effectiveTeam.length > 0 ? Math.max(...effectiveTeam.map((m) => m.level)) : undefined),
    [effectiveTeam],
  );

  const hasDynamicBossLevels = useMemo(
    () => Boolean(selectedBoss?.team.some((bp) => isDynamicBossLevel(bp.level))),
    [selectedBoss],
  );

  const bossTeamSets = useMemo(() => {
    if (!data || !selectedBoss) return [];
    return selectedBoss.team.map((bp, idx) => {
      const base = bossMonToCalcSet(bp, data, selectedBoss.levelCap || 50, minGrind, playerMaxLevel);
      const ov = bossOverrides[idx];
      return ov ? { ...base, ...ov, boosts: ov.boosts ?? base.boosts } : base;
    });
  }, [data, selectedBoss, minGrind, bossOverrides, playerMaxLevel]);

  const safeBossIdx = Math.min(activeBossIdx, Math.max(0, bossTeamSets.length - 1));
  const bossMon = bossTeamSets[safeBossIdx];

  const analysis = useMemo(() => {
    if (!data || !playerMon || !bossMon || bossTeamSets.length === 0) return null;
    return analyzeMatchup(playerMon, bossTeamSets, safeBossIdx, data, field, minGrind);
  }, [data, playerMon, bossMon, bossTeamSets, safeBossIdx, field, minGrind]);

  const filteredBossOptions = useMemo(() => {
    const q = normalizeText(bossSearch);
    const list = modeBosses;
    if (!q) return list;
    return list.filter(
      (b) => normalizeText(b.displayName).includes(q) || normalizeText(b.category).includes(q),
    );
  }, [modeBosses, bossSearch]);

  // All names for datalists
  const speciesOptions = useMemo(() => (data ? data.species.map((s) => s.displayName) : []), [data]);
  const itemOptions = useMemo(() => (data ? data.items.map((i) => i.name) : []), [data]);

  // Team matchup matrix
  const matrixData = useMemo(() => {
    if (view !== 'matrix' || !data || bossTeamSets.length === 0 || effectiveTeam.length === 0) return null;
    return effectiveTeam.map((pMon) => {
      const pTypes = (pMon.speciesId != null ? data.speciesById[pMon.speciesId] : resolveSpeciesByName(pMon.speciesName, data))
        ?.types.map((t) => getTypeName(t, data)) || ['Normal'];
      const pSpe = getEffectiveSpeed(
        pMon, data,
        { tailwind: field.playerTailwind, webs: field.playerWebs },
        field, minGrind, isGrounded(pMon, pTypes, field),
      );
      const cells = bossTeamSets.map((bMon) => {
        const bTypes = (bMon.speciesId != null ? data.speciesById[bMon.speciesId] : resolveSpeciesByName(bMon.speciesName, data))
          ?.types.map((t) => getTypeName(t, data)) || ['Normal'];
        const bSpe = getEffectiveSpeed(
          bMon, data,
          { tailwind: field.bossTailwind, webs: field.bossWebs },
          field, minGrind, isGrounded(bMon, bTypes, field),
        );
        const pBest = pMon.moves
          .filter(Boolean)
          .map((mv) => calcSingleMove(pMon, bMon, mv, data, field, 'player', minGrind))
          .reduce<MoveCalcResult | null>((best, cur) => (!best || cur.maxPct > best.maxPct ? cur : best), null);
        const bBest = bMon.moves
          .filter(Boolean)
          .map((mv) => calcSingleMove(bMon, pMon, mv, data, field, 'boss', minGrind))
          .reduce<MoveCalcResult | null>((best, cur) => (!best || cur.maxPct > best.maxPct ? cur : best), null);
        const faster = field.isTrickRoom ? pSpe < bSpe : pSpe > bSpe;
        return { pBest, bBest, faster, tie: pSpe === bSpe };
      });
      return { mon: pMon, cells };
    });
  }, [view, data, bossTeamSets, effectiveTeam, field, minGrind]);

  if (!data || !selectedBoss) return null;

  const isBossSpoilerHidden =
    hideSpoilers && selectedBoss.spoiler && !revealedSpoilers.has(selectedBoss.id);

  const updatePlayerMonAt = (idx: number, patch: Partial<CalcMonSet>) => {
    const baseList = tracker.calcTeam.length > 0 ? [...tracker.calcTeam] : [...effectiveTeam];
    const current = baseList[idx];
    if (!current) return;
    const nextMon = { ...current, ...patch };
    if (patch.speciesName !== undefined) {
      const sp = resolveSpeciesByName(patch.speciesName, data);
      if (sp) {
        nextMon.speciesId = sp.id;
        nextMon.speciesName = sp.displayName;
      }
    }
    baseList[idx] = nextMon;
    setCalcTeam(baseList);
  };

  const updatePlayerMon = (patch: Partial<CalcMonSet>) => {
    updatePlayerMonAt(safePlayerIdx, patch);
  };

  const updatePlayerMove = (slot: number, value: string) => {
    const nextMoves = [...playerMon.moves];
    while (nextMoves.length <= slot) nextMoves.push('');
    nextMoves[slot] = value;
    updatePlayerMon({ moves: nextMoves.slice(0, 4) });
  };

  const addBlankMon = () => {
    const level = selectedBoss.levelCap || 50;
    const fresh = createCalcMonFromSpecies(1, 'Bulbasaur', level, data, { source: 'manual' });
    const baseList = tracker.calcTeam.length > 0 ? [...tracker.calcTeam] : [...effectiveTeam];
    const next = [...baseList, fresh];
    setCalcTeam(next);
    setActivePlayerIdx(next.length - 1);
  };

  const removePlayerMon = (idx: number) => {
    const baseList = tracker.calcTeam.length > 0 ? [...tracker.calcTeam] : [...effectiveTeam];
    const next = baseList.filter((_, i) => i !== idx);
    setCalcTeam(next);
    setActivePlayerIdx(Math.max(0, Math.min(safePlayerIdx, next.length - 1)));
  };

  const handleImportPaste = () => {
    const parsed = parsePokepaste(pasteText, data, selectedBoss.levelCap || 50);
    if (parsed.length === 0) {
      setPasteMsg('No valid Pokémon sets found. Check Showdown format.');
      return;
    }
    const baseList = pasteMode === 'append' ? (tracker.calcTeam.length > 0 ? [...tracker.calcTeam] : [...effectiveTeam]) : [];
    const next = [...baseList, ...parsed];
    setCalcTeam(next);
    setActivePlayerIdx(pasteMode === 'append' ? baseList.length : 0);
    setPasteText('');
    setPasteMsg(null);
    setShowPasteModal(false);
  };

  const handlePullFromTracker = () => {
    const entries = Object.values(tracker.encounters)
      .filter(
        (e) =>
          e.status === 'party' ||
          e.status === 'alive' ||
          e.status === 'caught' ||
          (includeBoxed && e.status === 'boxed'),
      )
      .sort((a, b) => (a.status === 'party' ? 0 : 1) - (b.status === 'party' ? 0 : 1));
    if (entries.length === 0) {
      setPasteMsg('No eligible encounters in your Run Tracker yet.');
      return;
    }
    const fallbackLv = selectedBoss.levelCap || 50;
    const imported = entries.map((e) => {
      const base = createCalcMonFromSpecies(e.speciesId, e.pokemon, e.level ?? fallbackLv, data, {
        nickname: e.nickname,
        source: 'tracker',
      });
      return {
        ...base,
        level: e.level ?? base.level,
        nature: e.nature || base.nature,
        ability: e.ability || base.ability,
        item: e.item ?? base.item,
        gender: e.gender ?? base.gender,
        moves: e.moves && e.moves.some(Boolean) ? e.moves : base.moves,
        ivs: e.ivs ? { ...e.ivs } : base.ivs,
        evs: e.evs ? { ...e.evs } : base.evs,
      };
    });
    const baseList = pasteMode === 'append' ? (tracker.calcTeam.length > 0 ? [...tracker.calcTeam] : [...effectiveTeam]) : [];
    const next = [...baseList, ...imported];
    setCalcTeam(next);
    setActivePlayerIdx(pasteMode === 'append' ? baseList.length : 0);
    setPasteMsg(null);
    setShowPasteModal(false);
  };

  const handleCopyTeam = async () => {
    try {
      await navigator.clipboard.writeText(serializePokepaste(effectiveTeam, data));
      setCopiedPaste(true);
      window.setTimeout(() => setCopiedPaste(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const updateBossOverride = (idx: number, patch: Partial<CalcMonSet>) => {
    setBossOverrides((prev) => ({
      ...prev,
      [idx]: { ...(prev[idx] || {}), ...patch },
    }));
  };

  const getDefaultAbilityName = (sp: SpeciesEntry): string => {
    const first = sp.abilities[0];
    if (!first) return '';
    return first.name || data.abilitiesById[first.id]?.name || '';
  };

  const speciesHasAbility = (sp: SpeciesEntry, abName: string): boolean => {
    const target = normalizeText(abName);
    if (!target) return false;
    return sp.abilities.some((ab) => {
      const nm = ab.name || data.abilitiesById[ab.id]?.name || '';
      return normalizeText(nm) === target;
    });
  };

  const handlePlayerMegaSelect = (target: SpeciesEntry) => {
    if (!playerMon) return;
    const currentSp = playerMon.speciesId != null ? data.speciesById[playerMon.speciesId] : resolveSpeciesByName(playerMon.speciesName, data);
    if (target.id === currentSp?.id) return;
    const isSwitchingToAlt = target.isMega || Boolean(target.form && (!currentSp?.form || currentSp.id !== target.id));
    if (isSwitchingToAlt && currentSp && !currentSp.isMega && !currentSp.form) {
      setPlayerBaseAbilities((prev) => ({ ...prev, [playerMon.id]: playerMon.ability }));
    }
    // Keep current ability if the target form can legally have it (e.g. Stance Change, Zen Mode, Power Construct, Battle Bond)
    if (speciesHasAbility(target, playerMon.ability)) {
      updatePlayerMon({ speciesId: target.id, speciesName: target.displayName });
      return;
    }
    if (!target.isMega && !target.form) {
      const savedBaseAb = playerBaseAbilities[playerMon.id];
      const nextAb = savedBaseAb && speciesHasAbility(target, savedBaseAb) ? savedBaseAb : getDefaultAbilityName(target);
      updatePlayerMon({ speciesId: target.id, speciesName: target.displayName, ability: nextAb });
      return;
    }
    const nextAb = getDefaultAbilityName(target) || playerMon.ability;
    updatePlayerMon({ speciesId: target.id, speciesName: target.displayName, ability: nextAb });
  };

  const handleBossMegaSelect = (idx: number, target: SpeciesEntry) => {
    const bp = selectedBoss.team[idx];
    const origSp = bp.speciesId != null ? data.speciesById[bp.speciesId] : resolveSpeciesByName(bp.speciesName, data);
    if (origSp && target.id === origSp.id) {
      // Revert back to the boss's exact original species & ability
      setBossOverrides((prev) => {
        const cur = { ...(prev[idx] || {}) };
        delete cur.speciesId;
        delete cur.speciesName;
        delete cur.ability;
        return { ...prev, [idx]: cur };
      });
      return;
    }
    const curAb = bossTeamSets[idx]?.ability || '';
    const nextAb = speciesHasAbility(target, curAb) ? curAb : getDefaultAbilityName(target);
    updateBossOverride(idx, {
      speciesId: target.id,
      speciesName: target.displayName,
      ability: nextAb,
    });
  };

  const hcAntiSwitchChance =
    hcSwitchCounter >= 16 ? 50 : hcSwitchCounter >= 12 ? 33 : hcSwitchCounter >= 9 ? 25 : 0;

  const playerSp = playerMon?.speciesId != null ? data.speciesById[playerMon.speciesId] : resolveSpeciesByName(playerMon?.speciesName || '', data);
  const bossSp = bossMon?.speciesId != null ? data.speciesById[bossMon.speciesId] : resolveSpeciesByName(bossMon?.speciesName || '', data);
  const playerStats = playerMon ? computeMonStats(playerMon, data, minGrind) : null;
  const bossStats = bossMon ? computeMonStats(bossMon, data, minGrind) : null;

  const renderMoveRow = (
    res: MoveCalcResult,
    keyId: string,
    scored?: ScoredMove,
    side: 'player' | 'boss' = 'player',
  ) => {
    const isExp = expandedMove === keyId;
    const widthPct = Math.min(100, res.maxPct);
    const aiWidthPct = Math.min(100, res.aiPct);

    return (
      <div
        key={keyId}
        className={cn(
          'rounded-xl border transition overflow-hidden',
          scored?.isTop && side === 'boss'
            ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)]/30'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]',
        )}
      >
        <button
          type="button"
          onClick={() => setExpandedMove(isExp ? null : keyId)}
          className="w-full text-left p-2.5 space-y-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]/60 transition"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <TypeBadge type={data.types.find((t) => t.name.toLowerCase() === res.type.toLowerCase())} size="xs" />
              <SplitBadge split={res.category === 'Physical' ? 0 : res.category === 'Special' ? 1 : 2} />
              <span className="font-bold text-xs text-[var(--text-primary)] truncate">{res.moveName}</span>
              {res.priority > 0 && (
                <span className="font-mono-num text-[10px] font-bold px-1 py-0.2 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300">
                  +{res.priority}
                </span>
              )}
              {res.highRollBlindSpot && (
                <span
                  className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300"
                  title="Max roll KOs, but AI's 93% check falls short!"
                >
                  <AlertTriangle className="w-2.5 h-2.5" /> High-roll blind spot
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {scored && (
                <>
                  <span
                    className={cn(
                      'font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded',
                      scored.isTop
                        ? 'bg-[var(--accent)] text-white'
                        : scored.score < 0
                          ? 'bg-slate-500/15 text-slate-500'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
                    )}
                    title={`Internal score: ${scored.rawScore} (base 100 ${scored.score >= 0 ? '+' : ''}${scored.score})`}
                  >
                    {scored.score >= 0 ? `+${scored.score}` : scored.score}
                  </span>
                  {scored.pickPct > 0 && (
                    <span className="font-mono-num text-[10px] font-bold text-[var(--accent)]">
                      {scored.pickPct}%
                    </span>
                  )}
                </>
              )}
              <ChevronDown className={cn('w-3.5 h-3.5 text-[var(--text-muted)] transition', isExp && 'rotate-180')} />
            </div>
          </div>

          {res.category !== 'Status' && (
            <>
              <div className="flex items-center justify-between text-[11px] font-mono-num">
                <span className={cn('font-semibold', res.realCanOHKO ? 'text-red-500' : 'text-[var(--text-primary)]')}>
                  {res.isImmune ? '0%' : `${res.minPct}% – ${res.maxPct}%`}
                  <span className="text-[var(--text-muted)] font-normal ml-1">
                    ({res.minDmg}–{res.maxDmg} / {res.defenderMaxHp})
                  </span>
                </span>
                <span className={cn('font-bold', res.realCanOHKO ? 'text-red-500' : 'text-[var(--text-secondary)]')}>
                  {res.koText}
                </span>
              </div>
              <div className="relative h-2 w-full rounded-full bg-[var(--bg-surface)] overflow-hidden border border-[var(--border-subtle)]">
                <div
                  className={cn('h-full rounded-full transition-all', getDamageBarColor(res))}
                  style={{ width: `${widthPct}%` }}
                />
                {!res.isImmune && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-white dark:bg-slate-900/90"
                    style={{ left: `${aiWidthPct}%` }}
                    title={`RR 4.1 AI 93% check: ${res.aiDmg} (${res.aiPct}%)`}
                  />
                )}
              </div>
            </>
          )}

          {scored && scored.reasons.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {scored.reasons.map((r, ri) => (
                <span
                  key={ri}
                  className={cn(
                    'text-[10px] font-medium px-1.5 py-0.5 rounded',
                    r.delta > 0
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : r.delta < 0
                        ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                        : 'bg-[var(--bg-surface)] text-[var(--text-muted)]',
                  )}
                >
                  {r.label} ({r.delta >= 0 ? `+${r.delta}` : r.delta})
                </span>
              ))}
            </div>
          )}
        </button>

        {isExp && (
          <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 space-y-1.5 text-[11px]">
            <div className="text-[var(--text-secondary)]">{res.desc}</div>
            {res.category !== 'Status' && !res.isImmune && (
              <>
                <div className="font-mono-num text-[var(--text-muted)]">
                  <span className="font-semibold text-[var(--text-primary)]">AI 93% Roll:</span>{' '}
                  {res.aiDmg} ({res.aiPct}%) — {res.aiSeesKO ? 'Sees KO' : 'Does NOT see KO'}
                  <span className="ml-2 text-[10px]">(floor({res.maxDmg} × 93 / 100))</span>
                </div>
                <div className="font-mono-num text-[10px] text-[var(--text-muted)] break-all">
                  <span className="font-semibold text-[var(--text-secondary)]">16 Rolls:</span>{' '}
                  ({res.rolls.join(', ')})
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Shared datalists */}
      <datalist id="calc-species-list">{speciesOptions.map((n) => <option key={n} value={n} />)}</datalist>
      <datalist id="calc-items-list">{itemOptions.map((n) => <option key={n} value={n} />)}</datalist>

      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
              <Calculator className="w-6 h-6 text-[var(--accent)]" />
              Battle &amp; AI Calculator
            </h1>
            <ModePill mode={mode} />
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Exact Radical Red v4.1 stats &amp; damage rolls powered by <code className="text-[11px]">@smogon/calc</code> + ROM-verified v4.1 AI move &amp; switch-in scoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setField((f) => ({ ...f, gameType: 'Singles' }))}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition',
                field.gameType !== 'Doubles' ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900' : 'text-[var(--text-secondary)]',
              )}
              title="1v1 Singles mechanics & AI"
            >
              Singles
            </button>
            <button
              type="button"
              onClick={() => setField((f) => ({ ...f, gameType: 'Doubles' }))}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition',
                field.gameType === 'Doubles' ? 'bg-indigo-600 text-white' : 'text-[var(--text-secondary)]',
              )}
              title="2v2 Doubles mechanics (0.75× spread moves, Helping Hand, Friend Guard) & RR v4.1 Doubles AI"
            >
              <Users className="w-3.5 h-3.5" /> Doubles
            </button>
          </div>
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setView('matchup')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition',
                view === 'matchup' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]',
              )}
            >
              <Swords className="w-3.5 h-3.5" /> Matchup &amp; AI
            </button>
            <button
              type="button"
              onClick={() => setView('matrix')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition',
                view === 'matrix' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]',
              )}
            >
              <Grid3x3 className="w-3.5 h-3.5" /> Team Matrix
            </button>
          </div>
          <button
            type="button"
            onClick={() => setMinGrind((v) => !v)}
            className={cn(
              'px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap',
              minGrind
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
            )}
            title="Minimal Grinding Mode: all IVs 31, all EVs 0"
          >
            Min Grind: {minGrind ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={toggleRandomizerMode}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap',
              randomizerMode
                ? 'bg-purple-500/20 border-purple-500/40 text-purple-600 dark:text-purple-300'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]',
            )}
            title="Allow randomized abilities and moves in set editors (synced with Run Tracker)"
          >
            <Shuffle className="w-3 h-3" /> Randomizer: {randomizerMode ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => setShowAiGuide((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition whitespace-nowrap"
          >
            <Info className="w-3.5 h-3.5" /> AI Guide
          </button>
        </div>
      </div>

      {/* Collapsible AI Guide / Sources Banner */}
      {showAiGuide && (
        <div className="surface rounded-2xl p-4 space-y-2.5 text-xs border border-[var(--accent)]/30">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-[var(--text-primary)] flex items-center gap-1.5">
              <Brain className="w-4 h-4 text-[var(--accent)]" /> How Radical Red v4.1 AI Works (Open-Source Research)
            </h2>
            <button type="button" onClick={() => setShowAiGuide(false)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[var(--text-secondary)]">
            <div className="surface-2 rounded-xl p-3 space-y-1">
              <div className="font-bold text-[var(--text-primary)]">Move Scoring (Base 100)</div>
              <p>Every trainer uses smart AI. Fast KO = <strong>+9</strong>, strongest attack = <strong>+2</strong>, Taunt vs status = <strong>+8 to +15</strong>. KO checks use <code>floor(maxRoll × 93 / 100)</code> — NOT the 9th roll!</p>
            </div>
            <div className="surface-2 rounded-xl p-3 space-y-1">
              <div className="font-bold text-[var(--text-primary)]">Switch-In Cache Bug</div>
              <p>Benched AI mons never compute their own damage in v4.1, so switch-ins favor <strong>Outspeeds (+14, ties count)</strong> and <strong>Resists all (+17)</strong>. Toggle <em>Actual vs Theoretical</em> on the right to compare.</p>
            </div>
            <div className="surface-2 rounded-xl p-3 space-y-1">
              <div className="font-bold text-[var(--text-primary)]">v4.1 RNG &amp; Hardcore</div>
              <p>Hard switches only trigger on <strong>75% of turns</strong> (25% stay-in). In Hardcore, ping-pong switching (A→B→A) or raising the switch counter (≥9) triggers anti-switch re-picks.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)] pt-1">
            <span>Sources:</span>
            <a href="https://github.com/Owakeningowl/radical-red-ai" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-[var(--accent)] underline">Owakeningowl/radical-red-ai <ExternalLink className="w-3 h-3" /></a>
            <a href="https://github.com/senorale/radical-red-battle-ai" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-[var(--accent)] underline">senorale/radical-red-battle-ai <ExternalLink className="w-3 h-3" /></a>
            <a href="https://github.com/Skeli789/Complete-Fire-Red-Upgrade" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-[var(--accent)] underline">Skeli789/CFRU <ExternalLink className="w-3 h-3" /></a>
            <a href="https://github.com/smogon/damage-calc" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-[var(--accent)] underline">@smogon/calc <ExternalLink className="w-3 h-3" /></a>
          </div>
        </div>
      )}

      {/* Boss Picker Bar */}
      <div className="surface rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-2 shrink-0 text-xs font-bold text-[var(--text-secondary)]">
          <Swords className="w-4 h-4 text-[var(--accent)]" />
          Opponent ({getModeLabel(activeBossMode)}):
        </div>
        <input
          type="text"
          value={bossSearch}
          onChange={(e) => setBossSearch(e.target.value)}
          placeholder="Filter bosses..."
          className="px-2.5 py-1.5 rounded-lg text-xs bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)] sm:w-44 focus:outline-none focus:border-[var(--accent)]"
        />
        <select
          value={selectedBoss.id}
          onChange={(e) => navigate(`/calc/${e.target.value}`)}
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
        >
          {filteredBossOptions.map((b) => (
            <option key={b.id} value={b.id}>
              [{b.category}] {b.displayName}{b.subtitle ? ` — ${b.subtitle}` : ''}{b.levelCap ? ` (Cap ${b.levelCap})` : ''}
            </option>
          ))}
        </select>
        {hasDynamicBossLevels && playerMaxLevel != null && (
          <span
            className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 shrink-0 whitespace-nowrap"
            title="Boss levels automatically scale relative to the highest-level Pokémon on your current calculator team"
          >
            Scaled to max Lv.{playerMaxLevel}
          </span>
        )}
        <Link
          to={`/bosses/${selectedBoss.id}`}
          className="text-xs font-semibold text-[var(--accent)] hover:underline shrink-0 inline-flex items-center gap-1"
        >
          View Boss <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Spoiler check for selected boss */}
      {isBossSpoilerHidden ? (
        <div className="surface rounded-2xl p-8 text-center space-y-3">
          <Shield className="w-8 h-8 text-[var(--accent)] mx-auto" />
          <div className="font-bold text-base text-[var(--text-primary)]">
            {selectedBoss.displayName} is hidden by Spoiler Shield
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Reveal this late-game/postgame boss to run damage calculations and AI predictions.
          </p>
          <button
            type="button"
            onClick={() => revealSpoiler(selectedBoss.id)}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-[var(--accent)] text-white cursor-pointer hover:opacity-90 transition"
          >
            Reveal {selectedBoss.displayName}
          </button>
        </div>
      ) : view === 'matrix' ? (
        /* TEAM MATCHUP MATRIX VIEW */
        <div className="surface rounded-2xl p-4 space-y-3 overflow-x-auto">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="font-bold text-sm text-[var(--text-primary)]">
                Team Matchup Matrix vs. {selectedBoss.displayName}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Shows your best move dmg% (top) / boss best move dmg% (bottom) and speed advantage (⚡ faster). Click a cell to open that 1v1!
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPasteModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] text-white cursor-pointer hover:opacity-90"
            >
              <ClipboardPaste className="w-3.5 h-3.5" /> Import Team
            </button>
          </div>
          {tracker.calcTeam.length === 0 && (
            <div className="text-[11px] px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
              Showing a 2-Pokémon sample team. Click <strong>Import Team</strong> to load your Poképaste or Run Tracker roster.
            </div>
          )}
          <table className="w-full text-xs border-collapse min-w-[680px]">
            <thead>
              <tr>
                <th className="p-2 text-left text-[var(--text-muted)] font-semibold border-b border-[var(--border-subtle)]">Your Team</th>
                {bossTeamSets.map((b, bi) => {
                  const sp = b.speciesId != null ? data.speciesById[b.speciesId] : undefined;
                  return (
                    <th key={bi} className="p-2 text-center border-b border-[var(--border-subtle)]">
                      <div className="flex flex-col items-center gap-0.5">
                        <PokemonSprite species={sp} alt={b.speciesName} size={36} />
                        <span className="font-bold text-[11px] text-[var(--text-primary)] truncate max-w-[100px]">{b.speciesName}</span>
                        <span className="font-mono-num text-[10px] text-[var(--text-muted)]">Lv.{b.level}</span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {matrixData?.map((row, pi) => {
                const pSp = row.mon.speciesId != null ? data.speciesById[row.mon.speciesId] : undefined;
                return (
                  <tr key={row.mon.id} className="border-b border-[var(--border-subtle)] last:border-b-0">
                    <td className="p-2">
                      <div className="flex items-center gap-2">
                        <PokemonSprite species={pSp} alt={row.mon.speciesName} size={34} />
                        <div className="min-w-0">
                          <div className="font-bold text-[var(--text-primary)] truncate max-w-[120px]">
                            {row.mon.nickname || row.mon.speciesName}
                          </div>
                          <div className="font-mono-num text-[10px] text-[var(--text-muted)]">Lv.{row.mon.level}</div>
                        </div>
                      </div>
                    </td>
                    {row.cells.map((cell, bi) => {
                      const youOHKO = Boolean(cell.pBest?.realCanOHKO);
                      const bossOHKO = Boolean(cell.bBest?.realCanOHKO);
                      const cls =
                        youOHKO && cell.faster && !bossOHKO
                          ? 'bg-emerald-500/20 border-emerald-500/40'
                          : youOHKO && cell.faster
                            ? 'bg-emerald-500/15 border-emerald-500/30'
                            : bossOHKO && !cell.faster
                              ? 'bg-red-500/15 border-red-500/30'
                              : youOHKO
                                ? 'bg-amber-500/15 border-amber-500/30'
                                : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)]';
                      return (
                        <td key={bi} className="p-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActivePlayerIdx(pi);
                              setActiveBossIdx(bi);
                              setView('matchup');
                            }}
                            className={cn('w-full rounded-lg border p-1.5 text-center font-mono-num cursor-pointer hover:brightness-110 transition', cls)}
                          >
                            <div className="text-[11px] font-bold text-[var(--text-primary)]">
                              {cell.faster ? '⚡ ' : cell.tie ? '≈ ' : ''}
                              {cell.pBest ? `${Math.round(cell.pBest.maxPct)}%` : '—'}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              vs {cell.bBest ? `${Math.round(cell.bBest.maxPct)}%` : '—'}
                            </div>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : field.gameType === 'Doubles' ? (
        /* 2v2 DOUBLES MATCHUP & AI WORKSPACE */
        <div className="space-y-4">
          <div className="surface rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[var(--text-secondary)] flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-500" />
              <span><strong>Your Team ({effectiveTeam.length})</strong> · Click <em>Singles</em> to edit full movesets/EVs, or import a Poképaste here.</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPasteMsg(null);
                  setShowPasteModal(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--accent)] text-white cursor-pointer hover:opacity-90"
              >
                <ClipboardPaste className="w-3.5 h-3.5" /> Import
              </button>
              <button
                type="button"
                onClick={handleCopyTeam}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] cursor-pointer hover:border-[var(--accent)]"
              >
                {copiedPaste ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                {copiedPaste ? 'Copied' : 'Export'}
              </button>
              <button
                type="button"
                onClick={addBlankMon}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] cursor-pointer hover:border-[var(--accent)]"
                title="Add Pokémon"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>

          <DoublesCalcView
            data={data}
            playerTeam={effectiveTeam}
            bossTeam={bossTeamSets}
            p1Idx={safePlayerIdx}
            p2Idx={playerSlot2Idx}
            b1Idx={safeBossIdx}
            b2Idx={bossSlot2Idx}
            field={field}
            minGrind={minGrind}
            switchViewMode={switchViewMode}
            onChangeSwitchViewMode={setSwitchViewMode}
            onSelectP1={setActivePlayerIdx}
            onSelectP2={setPlayerSlot2Idx}
            onSelectB1={setActiveBossIdx}
            onSelectB2={setBossSlot2Idx}
            onUpdatePlayerMon={updatePlayerMonAt}
            onUpdateBossOverride={updateBossOverride}
            onBossFormSelect={handleBossMegaSelect}
          />

          {/* Shared Collapsible Field Conditions (Doubles) */}
          <div className="surface rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowField((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-surface-2)] transition"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[var(--accent)]" /> Field Conditions, Screens, Hazards &amp; Doubles Flags
              </span>
              <ChevronDown className={cn('w-4 h-4 text-[var(--text-muted)] transition', showField && 'rotate-180')} />
            </button>
            {showField && (
              <div className="px-4 pb-4 pt-2 border-t border-[var(--border-subtle)] space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] font-semibold text-[var(--text-muted)]">Weather</span>
                    <select
                      value={field.weather}
                      onChange={(e) => setField((f) => ({ ...f, weather: e.target.value as FieldState['weather'] }))}
                      className="w-full px-2 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                    >
                      <option value="">None</option>
                      <option value="Sun">Sun</option>
                      <option value="Rain">Rain</option>
                      <option value="Sand">Sand</option>
                      <option value="Snow">Snow</option>
                    </select>
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] font-semibold text-[var(--text-muted)]">Terrain</span>
                    <select
                      value={field.terrain}
                      onChange={(e) => setField((f) => ({ ...f, terrain: e.target.value as FieldState['terrain'] }))}
                      className="w-full px-2 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                    >
                      <option value="">None</option>
                      <option value="Electric">Electric</option>
                      <option value="Grassy">Grassy</option>
                      <option value="Misty">Misty</option>
                      <option value="Psychic">Psychic</option>
                    </select>
                  </label>
                  <label className="flex items-end pb-1 gap-1.5 text-[11px] cursor-pointer">
                    <input type="checkbox" checked={field.isTrickRoom} onChange={(e) => setField((f) => ({ ...f, isTrickRoom: e.target.checked }))} />
                    Trick Room
                  </label>
                  <label className="flex items-end pb-1 gap-1.5 text-[11px] cursor-pointer">
                    <input type="checkbox" checked={field.isTurnOne} onChange={(e) => setField((f) => ({ ...f, isTurnOne: e.target.checked }))} />
                    Turn 1 (Fake Out)
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Your Side</div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {([
                        ['playerReflect', 'Reflect'],
                        ['playerLightScreen', 'Light Screen'],
                        ['playerAuroraVeil', 'Aurora Veil'],
                        ['playerTailwind', 'Tailwind'],
                        ['playerFriendGuard', 'Friend Guard'],
                        ['playerSR', 'Stealth Rock'],
                        ['playerWebs', 'Sticky Web'],
                      ] as const).map(([k, l]) => (
                        <label key={k} className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                          <input type="checkbox" checked={Boolean(field[k])} onChange={(e) => setField((f) => ({ ...f, [k]: e.target.checked }))} />
                          {l}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Boss Side</div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {([
                        ['bossReflect', 'Reflect'],
                        ['bossLightScreen', 'Light Screen'],
                        ['bossAuroraVeil', 'Aurora Veil'],
                        ['bossTailwind', 'Tailwind'],
                        ['bossFriendGuard', 'Friend Guard'],
                        ['bossHelpingHand', 'Helping Hand'],
                        ['bossSR', 'Stealth Rock'],
                        ['bossWebs', 'Sticky Web'],
                      ] as const).map(([k, l]) => (
                        <label key={k} className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                          <input type="checkbox" checked={Boolean(field[k])} onChange={(e) => setField((f) => ({ ...f, [k]: e.target.checked }))} />
                          {l}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* MAIN 3-COLUMN MATCHUP & AI WORKSPACE */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT: YOUR TEAM & ACTIVE EDITOR (4 cols) */}
          <div className="xl:col-span-4 space-y-3">
            <div className="surface rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-bold text-sm text-[var(--text-primary)] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[var(--accent)]" /> Your Team
                  {tracker.calcTeam.length === 0 && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Sample
                    </span>
                  )}
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowPasteModal(true)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-[var(--accent)] text-white cursor-pointer hover:opacity-90 transition"
                  >
                    <ClipboardPaste className="w-3 h-3" /> Import
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyTeam}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition"
                    title="Copy team as Poképaste"
                  >
                    {copiedPaste ? <Check className="w-3 h-3 text-emerald-500" /> : <ClipboardCopy className="w-3 h-3" />}
                    {copiedPaste ? 'Copied' : 'Export'}
                  </button>
                  <button
                    type="button"
                    onClick={addBlankMon}
                    className="p-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    title="Add Pokémon"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Team Strip */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {effectiveTeam.map((m, idx) => {
                  const sp = m.speciesId != null ? data.speciesById[m.speciesId] : resolveSpeciesByName(m.speciesName, data);
                  const active = idx === safePlayerIdx;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActivePlayerIdx(idx)}
                      className={cn(
                        'relative flex flex-col items-center p-1.5 rounded-xl border min-w-[70px] shrink-0 transition cursor-pointer',
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--text-muted)]',
                      )}
                    >
                      <PokemonSprite species={sp} alt={m.speciesName} size={36} />
                      <span className="text-[10px] font-semibold truncate max-w-[68px] text-[var(--text-primary)]">
                        {m.nickname || m.speciesName.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Player Mon Editor */}
              {playerMon && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="flex items-start gap-3">
                    <div className="p-1.5 rounded-xl surface-2 border border-[var(--border-subtle)] shrink-0">
                      <PokemonSprite species={playerSp} alt={playerMon.speciesName} size={52} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          list="calc-species-list"
                          value={playerMon.speciesName}
                          onChange={(e) => updatePlayerMon({ speciesName: e.target.value })}
                          className="flex-1 min-w-0 px-2 py-1 rounded-lg text-xs font-bold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => removePlayerMon(safePlayerIdx)}
                          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                          title="Remove from team"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {playerSp && (
                        <>
                          <div className="flex gap-1 flex-wrap">
                            {playerSp.types.map((tid) => (
                              <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />
                            ))}
                            {playerStats && (
                              <span className="font-mono-num text-[10px] text-[var(--text-muted)] ml-auto">
                                HP {playerStats.hp} · Spe {playerStats.spe}
                              </span>
                            )}
                          </div>
                          <MegaToggleBar species={playerSp} data={data} onSelectSpecies={handlePlayerMegaSelect} />
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">Level</span>
                      <NumericInput
                        key={`lvl-${playerMon.id}`}
                        min={1}
                        max={100}
                        value={playerMon.level}
                        onCommit={(level) => updatePlayerMon({ level })}
                        className="w-full px-2 py-1 rounded-lg font-mono-num bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">Nature</span>
                      <select
                        value={playerMon.nature}
                        onChange={(e) => updatePlayerMon({ nature: e.target.value })}
                        className="w-full px-2 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                      >
                        {NATURES.map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">HP %</span>
                      <NumericInput
                        key={`hp-${playerMon.id}`}
                        min={1}
                        max={100}
                        value={playerMon.curHpPct ?? 100}
                        onCommit={(curHpPct) => updatePlayerMon({ curHpPct })}
                        className="w-full px-2 py-1 rounded-lg font-mono-num bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">Ability</span>
                      <AbilityPicker
                        value={playerMon.ability}
                        species={playerSp}
                        data={data}
                        randomizerMode={randomizerMode}
                        onChange={(ab) => updatePlayerMon({ ability: ab })}
                      />
                    </div>
                    <label className="space-y-0.5">
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">Held Item</span>
                      <input
                        list="calc-items-list"
                        value={playerMon.item}
                        onChange={(e) => updatePlayerMon({ item: e.target.value })}
                        placeholder="None"
                        className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                      />
                    </label>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">Moves</span>
                      <span className="text-[9px] text-[var(--text-muted)]">
                        {randomizerMode ? 'All moves' : 'Lv-Up → TM → Egg → Tutor'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[0, 1, 2, 3].map((slot) => (
                        <MovePicker
                          key={slot}
                          value={playerMon.moves[slot] || ''}
                          species={playerSp}
                          data={data}
                          randomizerMode={randomizerMode}
                          placeholder={`Move ${slot + 1}`}
                          onChange={(mv) => updatePlayerMove(slot, mv)}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-end">
                    <label className="space-y-0.5 text-xs">
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">Status</span>
                      <select
                        value={playerMon.status || ''}
                        onChange={(e) => updatePlayerMon({ status: e.target.value as CalcMonSet['status'] })}
                        className="w-full px-2 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                      >
                        {STATUS_OPTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowEvs((v) => !v)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]"
                    >
                      <Sliders className="w-3 h-3" /> {showEvs ? 'Hide' : 'Boosts / EVs'}
                    </button>
                  </div>

                  {showEvs && (
                    <div className="space-y-2 p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Stat Stages</div>
                      <div className="grid grid-cols-5 gap-1">
                        {BOOST_KEYS.map(({ key, label }) => (
                          <label key={key} className="text-center">
                            <span className="block text-[9px] text-[var(--text-muted)]">{label}</span>
                            <select
                              value={playerMon.boosts?.[key] ?? 0}
                              onChange={(e) =>
                                updatePlayerMon({ boosts: { ...(playerMon.boosts || {}), [key]: Number(e.target.value) } })
                              }
                              className="w-full px-0.5 py-0.5 rounded text-[10px] font-mono-num bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                            >
                              {[-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((v) => (
                                <option key={v} value={v}>{v > 0 ? `+${v}` : v}</option>
                              ))}
                            </select>
                          </label>
                        ))}
                      </div>
                      {!minGrind ? (
                        <>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] pt-1">EVs / IVs</div>
                          <div className="grid grid-cols-6 gap-1">
                            {STAT_KEYS.map(({ key, label }) => (
                              <div key={key} className="space-y-0.5 text-center">
                                <span className="block text-[9px] text-[var(--text-muted)]">{label}</span>
                                <NumericInput
                                  key={`ev-${playerMon.id}-${key}`}
                                  min={0}
                                  max={252}
                                  value={playerMon.evs[key]}
                                  onCommit={(val) =>
                                    updatePlayerMon({ evs: { ...playerMon.evs, [key]: val } })
                                  }
                                  className="w-full px-0.5 py-0.5 rounded text-[10px] font-mono-num bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center"
                                  title="EV"
                                />
                                <NumericInput
                                  key={`iv-${playerMon.id}-${key}`}
                                  min={0}
                                  max={31}
                                  value={playerMon.ivs[key]}
                                  onCommit={(val) =>
                                    updatePlayerMon({ ivs: { ...playerMon.ivs, [key]: val } })
                                  }
                                  className="w-full px-0.5 py-0.5 rounded text-[10px] font-mono-num bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center text-[var(--text-muted)]"
                                  title="IV"
                                />
                              </div>
                            ))}
                          </div>
                        </>
                      ) : (
                        <div className="text-[10px] text-[var(--text-muted)]">Min Grind is ON (31 IVs / 0 EVs). Toggle Min Grind OFF above to edit EVs/IVs.</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* CENTER: DAMAGE RESULTS & AI VERDICT (5 cols) */}
          <div className="xl:col-span-5 space-y-3">
            {analysis && bossMon && playerMon && (
              <>
                {/* Speed & Prediction Summary */}
                <div className="surface rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <Gauge className="w-4 h-4 text-[var(--accent)]" />
                      <span className="font-mono-num text-[var(--text-primary)]">{playerMon.nickname || playerMon.speciesName} ({analysis.playerSpe})</span>
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      <span className="font-mono-num text-[var(--text-primary)]">{bossMon.speciesName} ({analysis.bossSpe})</span>
                    </div>
                    <span
                      className={cn(
                        'text-[11px] font-bold px-2 py-0.5 rounded-full',
                        analysis.speedTie
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : analysis.bossMovesFirst
                            ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                      )}
                    >
                      {analysis.speedTie
                        ? 'Speed Tie (AI assumes slower!)'
                        : analysis.bossMovesFirst
                          ? `${bossMon.speciesName} moves first`
                          : 'You move first'}
                    </span>
                  </div>

                  {/* Prediction + Style */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="surface-2 rounded-xl px-2.5 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">AI Role / Style</div>
                      <div className="font-bold text-[var(--text-primary)] flex items-center gap-1 mt-0.5">
                        <Brain className="w-3.5 h-3.5 text-[var(--accent)]" /> {analysis.bossStyle}
                      </div>
                    </div>
                    <div className="surface-2 rounded-xl px-2.5 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">AI Expects You To Click</div>
                      <div className="font-bold text-[var(--text-primary)] mt-0.5 truncate">
                        {analysis.predictedPlayerMove}
                      </div>
                    </div>
                  </div>

                  {/* Mid-Turn Hard Switch Alert */}
                  {analysis.hardSwitch.triggered && (
                    <div className="rounded-xl p-2.5 bg-amber-500/10 border border-amber-500/35 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2 font-bold text-amber-700 dark:text-amber-300">
                        <span className="inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" /> Mid-Turn Hard Switch Likely
                        </span>
                        <span className="font-mono-num">~{analysis.hardSwitch.chancePct}% / 25% stay</span>
                      </div>
                      <ul className="list-disc list-inside text-[11px] text-amber-800 dark:text-amber-200/90 space-y-0.5">
                        {analysis.hardSwitch.reasons.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Boss Moves -> You (AI Scored!) */}
                <div className="surface rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="font-bold text-sm text-[var(--text-primary)] flex items-center gap-1.5">
                      <Brain className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span>{bossMon.speciesName}’s AI Picks → You</span>
                    </h2>
                    <span className="text-[10px] text-[var(--text-muted)] whitespace-nowrap shrink-0">v4.1 score · ties random</span>
                  </div>
                  <div className="space-y-2">
                    {analysis.bossMoves.map((sm, i) => renderMoveRow(sm.calc, `boss-${i}`, sm, 'boss'))}
                  </div>
                </div>

                {/* Your Moves -> Boss */}
                <div className="surface rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-bold text-sm text-[var(--text-primary)] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-500" />
                      Your Moves → {bossMon.speciesName}
                    </h2>
                    <span className="text-[10px] text-[var(--text-muted)]">Click move for 16 rolls</span>
                  </div>
                  <div className="space-y-2">
                    {analysis.playerMoves.length === 0 ? (
                      <div className="text-xs text-[var(--text-muted)] py-3 text-center">Add moves to your Pokémon on the left.</div>
                    ) : (
                      analysis.playerMoves.map((sm, i) => renderMoveRow(sm.calc, `player-${i}`, undefined, 'player'))
                    )}
                  </div>
                </div>

                {/* Collapsible Field Conditions & Turn Flags */}
                <div className="surface rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowField((v) => !v)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-surface-2)] transition"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-[var(--accent)]" /> Field Conditions, Hazards &amp; Turn Flags
                    </span>
                    <ChevronDown className={cn('w-4 h-4 text-[var(--text-muted)] transition', showField && 'rotate-180')} />
                  </button>
                  {showField && (
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--border-subtle)] space-y-3 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-0.5">
                          <span className="text-[10px] font-semibold text-[var(--text-muted)]">Weather</span>
                          <select
                            value={field.weather}
                            onChange={(e) => setField((f) => ({ ...f, weather: e.target.value as FieldState['weather'] }))}
                            className="w-full px-2 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                          >
                            <option value="">None</option>
                            <option value="Sun">Sun</option>
                            <option value="Rain">Rain</option>
                            <option value="Sand">Sand</option>
                            <option value="Snow">Snow</option>
                          </select>
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-[10px] font-semibold text-[var(--text-muted)]">Terrain</span>
                          <select
                            value={field.terrain}
                            onChange={(e) => setField((f) => ({ ...f, terrain: e.target.value as FieldState['terrain'] }))}
                            className="w-full px-2 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                          >
                            <option value="">None</option>
                            <option value="Electric">Electric</option>
                            <option value="Grassy">Grassy</option>
                            <option value="Misty">Misty</option>
                            <option value="Psychic">Psychic</option>
                          </select>
                        </label>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {([
                          ['isTrickRoom', 'Trick Room'],
                          ['isGravity', 'Gravity'],
                          ['isTurnOne', 'Turn 1 (Fake Out)'],
                          ['bossProtectedLastTurn', 'Boss used Protect'],
                        ] as const).map(([key, label]) => (
                          <label key={key} className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={field[key]}
                              onChange={(e) => setField((f) => ({ ...f, [key]: e.target.checked }))}
                            />
                            {label}
                          </label>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Your Side</div>
                          {([
                            ['playerReflect', 'Reflect'],
                            ['playerLightScreen', 'Light Screen'],
                            ['playerAuroraVeil', 'Aurora Veil'],
                            ['playerTailwind', 'Tailwind'],
                            ['playerSR', 'Stealth Rock'],
                            ['playerWebs', 'Sticky Web'],
                          ] as const).map(([k, l]) => (
                            <label key={k} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                              <input type="checkbox" checked={field[k]} onChange={(e) => setField((f) => ({ ...f, [k]: e.target.checked }))} />
                              {l}
                            </label>
                          ))}
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Boss Side</div>
                          {([
                            ['bossReflect', 'Reflect'],
                            ['bossLightScreen', 'Light Screen'],
                            ['bossAuroraVeil', 'Aurora Veil'],
                            ['bossTailwind', 'Tailwind'],
                            ['bossSR', 'Stealth Rock'],
                            ['bossWebs', 'Sticky Web'],
                          ] as const).map(([k, l]) => (
                            <label key={k} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                              <input type="checkbox" checked={field[k]} onChange={(e) => setField((f) => ({ ...f, [k]: e.target.checked }))} />
                              {l}
                            </label>
                          ))}
                          <label className="flex items-center gap-1.5 text-[11px]">
                            <span className="text-[var(--text-muted)]">Spikes:</span>
                            <select
                              value={field.bossSpikes}
                              onChange={(e) => setField((f) => ({ ...f, bossSpikes: Number(e.target.value) as 0 | 1 | 2 | 3 }))}
                              className="px-1 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] font-mono-num"
                            >
                              {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                            </select>
                          </label>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* RIGHT: BOSS TEAM & SWITCH-IN BAIT ORDER (3 cols) */}
          <div className="xl:col-span-3 space-y-3">
            {/* Active Boss Mon Info */}
            {bossMon && (
              <div className="surface rounded-2xl p-3.5 space-y-2">
                <div className="flex items-start gap-2.5">
                  <div className="p-1 rounded-xl surface-2 border border-[var(--border-subtle)] shrink-0">
                    <PokemonSprite species={bossSp} alt={bossMon.speciesName} size={46} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="font-bold text-xs text-[var(--text-primary)] leading-tight">{bossMon.speciesName}</span>
                      <span
                        className="font-mono-num text-[11px] font-bold text-[var(--accent)] shrink-0"
                        title={
                          isDynamicBossLevel(selectedBoss.team[safeBossIdx]?.level || '')
                            ? `Formula: ${selectedBoss.team[safeBossIdx]?.level} (your max: Lv.${playerMaxLevel ?? '—'})`
                            : undefined
                        }
                      >
                        Lv.{bossMon.level}
                      </span>
                    </div>
                    {bossSp && (
                      <>
                        <div className="flex gap-1 flex-wrap">
                          {bossSp.types.map((tid) => <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />)}
                        </div>
                        <MegaToggleBar
                          species={bossSp}
                          data={data}
                          onSelectSpecies={(target) => handleBossMegaSelect(safeBossIdx, target)}
                        />
                      </>
                    )}
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {bossMon.nature} · {bossMon.ability}
                    </div>
                    {bossMon.item && (
                      <div className="flex items-center gap-1 text-[11px] text-[var(--text-primary)]">
                        <ItemSprite name={bossMon.item} size={14} /> {bossMon.item}
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[var(--text-muted)]">Boss HP%</span>
                    <NumericInput
                      key={`bhp-${selectedBoss.id}-${safeBossIdx}`}
                      min={1}
                      max={100}
                      value={bossMon.curHpPct ?? 100}
                      onCommit={(curHpPct) => updateBossOverride(safeBossIdx, { curHpPct })}
                      className="w-full px-2 py-0.5 rounded font-mono-num bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-[var(--text-muted)]">Status</span>
                    <select
                      value={bossMon.status || ''}
                      onChange={(e) => updateBossOverride(safeBossIdx, { status: e.target.value as CalcMonSet['status'] })}
                      className="w-full px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]"
                    >
                      {STATUS_OPTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </label>
                </div>
                {bossStats && (
                  <div className="font-mono-num text-[10px] text-[var(--text-muted)] flex justify-between pt-1 border-t border-[var(--border-subtle)]">
                    <span>HP {bossStats.hp}</span>
                    <span>Def {bossStats.def}</span>
                    <span>SpD {bossStats.spd}</span>
                    <span>Spe {bossStats.spe}</span>
                  </div>
                )}
              </div>
            )}

            {/* Boss Team / Post-KO Switch-In Ranking */}
            <div className="surface rounded-2xl p-3.5 space-y-2.5">
              <div className="flex flex-col gap-1.5">
                <h2 className="font-bold text-xs text-[var(--text-primary)]">Post-KO Switch-In Order</h2>
                <div className="inline-flex self-start rounded border border-[var(--border-subtle)] p-0.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setSwitchViewMode('actual')}
                    className={cn('px-2 py-0.5 rounded cursor-pointer whitespace-nowrap', switchViewMode === 'actual' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-muted)]')}
                    title="Actual v4.1 (bench damage cache bug: own damage = 0)"
                  >
                    v4.1
                  </button>
                  <button
                    type="button"
                    onClick={() => setSwitchViewMode('theoretical')}
                    className={cn('px-2 py-0.5 rounded cursor-pointer whitespace-nowrap', switchViewMode === 'theoretical' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-muted)]')}
                    title="Theoretical (without cache bug)"
                  >
                    No-Bug
                  </button>
                </div>
              </div>

              <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                {switchViewMode === 'actual'
                  ? 'Actual RR v4.1 scoring (bench damage cache bug active — favors Speed +14 & Resists all +17). Click a mon to set active.'
                  : 'Theoretical scoring without the bench damage cache bug (adds +31 KO & +8 priority/Moxie).'}
              </p>

              <div className="space-y-1.5">
                {analysis?.switchIns
                  .slice()
                  .sort((a, b) =>
                    switchViewMode === 'actual'
                      ? b.actualScore - a.actualScore || b.index - a.index
                      : b.theoreticalScore - a.theoreticalScore || b.index - a.index,
                  )
                  .map((s) => {
                    const sp = s.mon.speciesId != null ? data.speciesById[s.mon.speciesId] : undefined;
                    const score = switchViewMode === 'actual' ? s.actualScore : s.theoreticalScore;
                    const reasons = switchViewMode === 'actual' ? s.actualReasons : s.theoreticalReasons;
                    return (
                      <button
                        key={s.index}
                        type="button"
                        onClick={() => setActiveBossIdx(s.index)}
                        className={cn(
                          'w-full text-left rounded-xl p-2 border transition cursor-pointer space-y-1',
                          s.skipped
                            ? 'opacity-50 border-[var(--border-subtle)] bg-[var(--bg-surface-2)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] hover:border-[var(--accent)]',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <PokemonSprite species={sp} alt={s.mon.speciesName} size={30} />
                            <div className="min-w-0">
                              <div className="font-bold text-xs text-[var(--text-primary)] truncate">
                                #{s.index + 1} {s.mon.speciesName}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)]">
                                Lv.{s.mon.level}{s.hazardDmg.pct > 0 ? ` · -${s.hazardDmg.pct}% haz` : ''}
                              </div>
                            </div>
                          </div>
                          <span
                            className={cn(
                              'font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-lg shrink-0',
                              s.skipped
                                ? 'bg-slate-500/20 text-slate-500'
                                : score >= 30
                                  ? 'bg-[var(--accent)] text-white'
                                  : score >= 14
                                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                            )}
                          >
                            {s.skipped ? 'SKIP' : score}
                          </span>
                        </div>
                        {s.skipped ? (
                          <div className="text-[10px] text-red-500">{s.skipped}</div>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {reasons.map((r, ri) => (
                              <span
                                key={ri}
                                className={cn(
                                  'text-[9px] font-medium px-1 py-0.5 rounded',
                                  r.delta > 0 ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/10 text-red-600 dark:text-red-400',
                                )}
                              >
                                {r.label} ({r.delta > 0 ? `+${r.delta}` : r.delta})
                              </span>
                            ))}
                            {s.removalOverride && (
                              <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300">
                                Hazard removal override
                              </span>
                            )}
                          </div>
                        )}
                        {s.tieNote && switchViewMode === 'actual' && (
                          <div className="text-[9px] text-amber-600 dark:text-amber-400">{s.tieNote}</div>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Hardcore Anti-Switch Counter */}
            <div className={cn('surface rounded-2xl p-3.5 space-y-2', mode === 'hardcore' && 'border border-red-500/35')}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs text-[var(--text-primary)] flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-red-500" /> HC Anti-Switch Counter
                </span>
                <span className={cn('font-mono-num text-xs font-extrabold px-2 py-0.5 rounded', hcAntiSwitchChance > 0 ? 'bg-red-500/15 text-red-500' : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)]')}>
                  {hcSwitchCounter} ({hcAntiSwitchChance}%)
                </span>
              </div>
              <p className="text-[10px] text-[var(--text-muted)]">
                Tracks Hardcore anti-abuse input-read re-pick chance (≥9: 25%, ≥12: 33%, ≥16: 50%). Ping-pong A→B→A always triggers!
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setHcSwitchCounter((c) => c + 3)}
                  className="flex-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--accent)] cursor-pointer"
                >
                  + Switch (+3)
                </button>
                <button
                  type="button"
                  onClick={() => setHcSwitchCounter((c) => Math.max(0, c - 1))}
                  className="flex-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] cursor-pointer"
                >
                  Turn (-1)
                </button>
                <button
                  type="button"
                  onClick={() => setHcSwitchCounter(0)}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] cursor-pointer"
                  title="Reset counter on KO"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Poképaste / Run Tracker Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="surface rounded-2xl p-5 max-w-lg w-full space-y-3 shadow-2xl border border-[var(--border-subtle)]">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-base text-[var(--text-primary)] flex items-center gap-2">
                <ClipboardPaste className="w-4 h-4 text-[var(--accent)]" /> Import Your Team
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowPasteModal(false);
                  setPasteMsg(null);
                }}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="radio" checked={pasteMode === 'replace'} onChange={() => setPasteMode('replace')} />
                Replace team
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="radio" checked={pasteMode === 'append'} onChange={() => setPasteMode('append')} />
                Append to team
              </label>
            </div>

            {/* Run Tracker quick pull */}
            <div className="surface-2 rounded-xl p-3 flex items-center justify-between gap-2 flex-wrap">
              <div className="space-y-0.5">
                <div className="font-bold text-xs text-[var(--text-primary)]">Pull from Run Tracker (Party / Active + edited stats)</div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                  <input type="checkbox" checked={includeBoxed} onChange={(e) => setIncludeBoxed(e.target.checked)} />
                  Include boxed Pokémon
                </label>
              </div>
              <button
                type="button"
                onClick={handlePullFromTracker}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer transition"
              >
                Import Encounters
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Or paste Pokémon Showdown / Poképaste format:
                </label>
                <button
                  type="button"
                  onClick={() => setPasteText(SAMPLE_PASTE)}
                  className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Load sample
                </button>
              </div>
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={8}
                placeholder={`Psyduck @ Mystic Water\nAbility: Cloud Nine\nLevel: 16\nModest Nature\n- Water Pulse\n- Ice Beam`}
                className="w-full p-2.5 rounded-xl font-mono-num text-xs bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            {pasteMsg && (
              <div className="text-xs text-red-500 font-semibold">{pasteMsg}</div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowPasteModal(false);
                  setPasteMsg(null);
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportPaste}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[var(--accent)] text-white hover:opacity-90 cursor-pointer transition"
              >
                Parse Poképaste
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
