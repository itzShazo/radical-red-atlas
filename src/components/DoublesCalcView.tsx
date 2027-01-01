import React, { useMemo, useState } from 'react';
import { Brain, ChevronDown, HandHelping, Shield, Sparkles, Swords, Users } from 'lucide-react';
import type { AtlasDataset, CalcMonSet, SpeciesEntry } from '../types';
import type { FieldState, MoveCalcResult } from '../lib/calcEngine';
import { computeMonStats } from '../lib/calcEngine';
import { analyzeDoublesMatchup, type DoublesMoveOption, type DoublesSlotPlan } from '../lib/rrDoublesAi';
import { resolveSpeciesByName } from '../lib/pokepaste';
import { cn } from '../lib/utils';
import { ItemSprite, PokemonSprite, SplitBadge, TypeBadge } from './ui';
import { MegaToggleBar } from './SetEditorDropdowns';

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

const DoublesHpInput: React.FC<{ value: number; onCommit: (val: number) => void }> = ({ value, onCommit }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const prevRef = React.useRef<number>(value);

  return (
    <label className="flex items-center gap-1 bg-[var(--bg-surface)] rounded-md px-1.5 py-0.5 border border-[var(--border-subtle)]">
      <span className="text-[var(--text-muted)]">HP%</span>
      <input
        type="number"
        min={1}
        max={100}
        value={draft !== null ? draft : value}
        onFocus={() => {
          prevRef.current = value;
          setDraft(String(value));
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const trimmed = raw.trim();
          if (trimmed === '') return;
          if (/^-?\d+$/.test(trimmed)) {
            const n = Number(trimmed);
            if (n >= 1 && n <= 100) onCommit(n);
          }
        }}
        onBlur={() => {
          const trimmed = (draft ?? '').trim();
          if (trimmed === '' || !Number.isFinite(Number(trimmed))) onCommit(prevRef.current);
          else onCommit(Math.max(1, Math.min(100, Math.round(Number(trimmed)))));
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          else if (e.key === 'Escape') {
            onCommit(prevRef.current);
            setDraft(null);
            e.currentTarget.blur();
          }
        }}
        className="w-full bg-transparent font-mono-num text-right outline-none"
      />
    </label>
  );
};

interface DoublesCalcViewProps {
  data: AtlasDataset;
  playerTeam: CalcMonSet[];
  bossTeam: CalcMonSet[];
  p1Idx: number;
  p2Idx: number;
  b1Idx: number;
  b2Idx: number;
  field: FieldState;
  minGrind: boolean;
  switchViewMode: 'actual' | 'theoretical';
  onChangeSwitchViewMode: (m: 'actual' | 'theoretical') => void;
  onSelectP1: (idx: number) => void;
  onSelectP2: (idx: number) => void;
  onSelectB1: (idx: number) => void;
  onSelectB2: (idx: number) => void;
  onUpdatePlayerMon: (idx: number, patch: Partial<CalcMonSet>) => void;
  onUpdateBossOverride: (idx: number, patch: Partial<CalcMonSet>) => void;
  onBossFormSelect: (idx: number, target: SpeciesEntry) => void;
}

export const DoublesCalcView: React.FC<DoublesCalcViewProps> = ({
  data,
  playerTeam,
  bossTeam,
  p1Idx,
  p2Idx,
  b1Idx,
  b2Idx,
  field,
  minGrind,
  switchViewMode,
  onChangeSwitchViewMode,
  onSelectP1,
  onSelectP2,
  onSelectB1,
  onSelectB2,
  onUpdatePlayerMon,
  onUpdateBossOverride,
  onBossFormSelect,
}) => {
  const [p1HH, setP1HH] = useState(false);
  const [p2HH, setP2HH] = useState(false);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [showAllOpts, setShowAllOpts] = useState<Record<number, boolean>>({});
  const [playerTargetTab, setPlayerTargetTab] = useState<'p1' | 'p2'>('p1');

  const safeP1 = Math.min(p1Idx, Math.max(0, playerTeam.length - 1));
  const safeP2 = playerTeam.length > 1
    ? (Math.min(p2Idx, playerTeam.length - 1) === safeP1 ? (safeP1 + 1) % playerTeam.length : Math.min(p2Idx, playerTeam.length - 1))
    : -1;
  const safeB1 = Math.min(b1Idx, Math.max(0, bossTeam.length - 1));
  const safeB2 = bossTeam.length > 1
    ? (Math.min(b2Idx, bossTeam.length - 1) === safeB1 ? (safeB1 + 1) % bossTeam.length : Math.min(b2Idx, bossTeam.length - 1))
    : -1;

  const p1 = playerTeam[safeP1];
  const p2 = safeP2 >= 0 ? playerTeam[safeP2] : undefined;
  const b1 = bossTeam[safeB1];
  const b2 = safeB2 >= 0 ? bossTeam[safeB2] : undefined;

  const p1FriendGuard = Boolean(p2?.ability.toLowerCase() === 'friend guard' || field.playerFriendGuard);
  const p2FriendGuard = Boolean(p1?.ability.toLowerCase() === 'friend guard' || field.playerFriendGuard);

  const analysis = useMemo(() => {
    if (!p1 || !b1) return null;
    return analyzeDoublesMatchup(
      p1, p2, bossTeam, safeB1, safeB2 >= 0 ? safeB2 : undefined,
      data, field, minGrind,
      { p1HelpingHand: p1HH, p2HelpingHand: p2HH, p1FriendGuard, p2FriendGuard },
    );
  }, [p1, p2, bossTeam, safeB1, safeB2, data, field, minGrind, p1HH, p2HH, p1FriendGuard, p2FriendGuard]);

  if (!p1 || !b1 || !analysis) return null;

  const getSp = (m?: CalcMonSet) =>
    m ? (m.speciesId != null ? data.speciesById[m.speciesId] : resolveSpeciesByName(m.speciesName, data)) : undefined;

  const renderSlotCard = (
    mon: CalcMonSet,
    side: 'player' | 'boss',
    slotLabel: string,
    slotIdx: number,
    options: CalcMonSet[],
    onSelectSlot: (idx: number) => void,
    spe: number,
    helpingHand?: boolean,
    onToggleHH?: () => void,
  ) => {
    const sp = getSp(mon);
    const stats = computeMonStats(mon, data, minGrind);
    return (
      <div className={cn('surface-2 rounded-xl p-2.5 space-y-2 border', side === 'player' ? 'border-emerald-500/25' : 'border-red-500/25')}>
        <div className="flex items-center justify-between gap-2">
          <span className={cn('text-[10px] font-extrabold uppercase tracking-wider', side === 'player' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500')}>
            {slotLabel}
          </span>
          <span className="font-mono-num text-[10px] text-[var(--text-muted)]">
            Lv.{mon.level} · HP {stats.hp} · Spe {spe}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <PokemonSprite species={sp} alt={mon.speciesName} size={40} />
          <div className="flex-1 min-w-0 space-y-1">
            <select
              value={slotIdx}
              onChange={(e) => onSelectSlot(Number(e.target.value))}
              className="w-full px-2 py-1 rounded-lg text-xs font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] cursor-pointer"
            >
              {options.map((opt, oi) => (
                <option key={`${side}-${oi}`} value={oi}>
                  #{oi + 1} {opt.speciesName} (Lv.{opt.level})
                </option>
              ))}
            </select>
            {sp && (
              <div className="flex items-center gap-1 flex-wrap">
                {sp.types.map((tid) => <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />)}
                {side === 'boss' && (
                  <MegaToggleBar species={sp} data={data} onSelectSpecies={(t) => onBossFormSelect(slotIdx, t)} />
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between gap-1.5 text-[10px]">
          <div className="truncate text-[var(--text-secondary)]">
            {mon.ability || '—'}
            {mon.item ? (
              <span className="inline-flex items-center gap-0.5 ml-1.5 text-[var(--text-primary)]">
                <ItemSprite name={mon.item} size={12} /> {mon.item}
              </span>
            ) : null}
          </div>
          {side === 'player' && onToggleHH && (
            <button
              type="button"
              onClick={onToggleHH}
              title="Helping Hand (1.5× move power)"
              className={cn(
                'inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-bold cursor-pointer shrink-0 transition',
                helpingHand
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:border-amber-500/50',
              )}
            >
              <HandHelping className="w-3 h-3" /> HH
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <DoublesHpInput
            key={`dhp-${side}-${slotIdx}-${mon.id}`}
            value={mon.curHpPct ?? 100}
            onCommit={(val) => {
              if (side === 'player') onUpdatePlayerMon(slotIdx, { curHpPct: val });
              else onUpdateBossOverride(slotIdx, { curHpPct: val });
            }}
          />
          <select
            value={mon.status || ''}
            onChange={(e) => {
              const st = e.target.value as CalcMonSet['status'];
              if (side === 'player') onUpdatePlayerMon(slotIdx, { status: st });
              else onUpdateBossOverride(slotIdx, { status: st });
            }}
            className="bg-[var(--bg-surface)] rounded-md px-1.5 py-0.5 border border-[var(--border-subtle)] cursor-pointer"
          >
            {STATUS_OPTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>
    );
  };

  const renderBossOption = (opt: DoublesMoveOption, key: string) => {
    const res = opt.target === 'P2' && opt.calcP2 ? opt.calcP2 : opt.calcP1;
    const isExp = expandedKey === key;
    const widthPct = Math.min(100, res.maxPct);
    const aiWidthPct = Math.min(100, res.aiPct);
    const targetBadgeCls =
      opt.target === 'Both'
        ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
        : opt.target === 'P1'
          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
          : opt.target === 'P2'
            ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
            : 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
    const targetName =
      opt.target === 'Both'
        ? 'Both'
        : opt.target === 'P1'
          ? `→ ${p1.speciesName}`
          : opt.target === 'P2'
            ? `→ ${p2?.speciesName || 'P2'}`
            : 'Self / Ally';

    return (
      <div
        key={key}
        className={cn(
          'rounded-xl border transition overflow-hidden',
          opt.isTop ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50' : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]',
        )}
      >
        <button
          type="button"
          onClick={() => setExpandedKey(isExp ? null : key)}
          className="w-full p-2 text-left cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <TypeBadge type={data.types.find((t) => t.name.toLowerCase() === res.type.toLowerCase())} size="xs" />
              <SplitBadge split={res.category === 'Physical' ? 0 : res.category === 'Special' ? 1 : 2} />
              <span className="font-bold text-xs text-[var(--text-primary)] truncate">{res.moveName}</span>
              <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded border whitespace-nowrap', targetBadgeCls)}>
                {targetName}
              </span>
              {res.isSpread && (
                <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                  0.75× Spread
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0 font-mono-num text-[11px]">
              <span className={cn('px-1.5 py-0.5 rounded font-extrabold', opt.score >= 10 ? 'bg-[var(--accent)] text-white' : opt.score < 0 ? 'bg-red-500/15 text-red-500' : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]')}>
                {opt.score >= 0 ? `+${opt.score}` : opt.score}
              </span>
              {opt.pickPct > 0 && <span className="font-bold text-[var(--accent)]">{opt.pickPct}%</span>}
              <ChevronDown className={cn('w-3.5 h-3.5 text-[var(--text-muted)] transition', isExp && 'rotate-180')} />
            </div>
          </div>

          {res.category !== 'Status' && opt.target === 'Both' && opt.calcP2 ? (
            <div className="grid grid-cols-2 gap-2 text-[10px] font-mono-num text-[var(--text-secondary)]">
              <div className="truncate">
                <span className="font-bold text-emerald-600 dark:text-emerald-400">P1:</span> {opt.calcP1.minPct}–{opt.calcP1.maxPct}% ({opt.calcP1.koText})
              </div>
              <div className="truncate">
                <span className="font-bold text-sky-600 dark:text-sky-400">P2:</span> {opt.calcP2.minPct}–{opt.calcP2.maxPct}% ({opt.calcP2.koText})
              </div>
            </div>
          ) : res.category !== 'Status' ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono-num text-[var(--text-secondary)]">
                <span>{res.minPct}% – {res.maxPct}% ({res.minDmg}–{res.maxDmg} / {res.defenderMaxHp})</span>
                <span className={cn('font-bold', res.realCanOHKO ? 'text-red-500' : res.is2HKO ? 'text-amber-600 dark:text-amber-400' : '')}>
                  {res.koText}
                </span>
              </div>
              <div className="relative h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden border border-[var(--border-subtle)]">
                <div className={cn('h-full rounded-full', getDamageBarColor(res))} style={{ width: `${widthPct}%` }} />
                {!res.isImmune && (
                  <div className="absolute top-0 bottom-0 w-0.5 bg-white dark:bg-slate-900" style={{ left: `${aiWidthPct}%` }} />
                )}
              </div>
            </div>
          ) : null}

          {opt.reasons.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {opt.reasons.map((r, ri) => (
                <span
                  key={ri}
                  className={cn(
                    'text-[9px] font-medium px-1.5 py-0.5 rounded',
                    r.delta > 0 ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : r.delta < 0 ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-[var(--bg-surface)] text-[var(--text-muted)]',
                  )}
                >
                  {r.label}{r.delta !== 0 ? ` (${r.delta > 0 ? `+${r.delta}` : r.delta})` : ''}
                </span>
              ))}
            </div>
          )}
        </button>

        {isExp && res.category !== 'Status' && !res.isImmune && (
          <div className="px-2.5 pb-2 pt-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 space-y-1 text-[10px] font-mono-num text-[var(--text-muted)]">
            <div className="font-sans text-[var(--text-secondary)]">{res.desc}</div>
            <div>AI 93% Roll: {res.aiDmg} ({res.aiPct}%) — {res.aiSeesKO ? 'Sees KO' : 'Does NOT see KO'}</div>
            <div className="break-all">16 Rolls: ({res.rolls.join(', ')})</div>
            {opt.target === 'Both' && opt.calcP2 && !opt.calcP2.isImmune && (
              <div className="pt-1 border-t border-[var(--border-subtle)]">
                <div className="font-sans text-[var(--text-secondary)]">P2: {opt.calcP2.desc}</div>
                <div className="break-all">P2 Rolls: ({opt.calcP2.rolls.join(', ')})</div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderSlotPlan = (plan: DoublesSlotPlan) => {
    const showAll = Boolean(showAllOpts[plan.bossSlotIdx]);
    const visible = showAll ? plan.options : plan.options.slice(0, 6);
    const sp = getSp(plan.mon);
    return (
      <div key={`plan-${plan.bossSlotIdx}`} className="surface rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <PokemonSprite species={sp} alt={plan.mon.speciesName} size={36} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-sm text-[var(--text-primary)]">{plan.mon.speciesName}</span>
                <span className={cn('text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded', plan.orderRank === 1 ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300' : 'bg-slate-500/15 text-[var(--text-muted)]')}>
                  {plan.orderRank === 1 ? '#1 Moves First' : '#2 Sees Ally'}
                </span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-[var(--accent)]">{plan.role}</span>
                <span className="font-mono-num">Spe {plan.spe}</span>
                <span>vs P1: <strong>{plan.speedVsP1}</strong></span>
                {plan.speedVsP2 && <span>vs P2: <strong>{plan.speedVsP2}</strong></span>}
                {plan.threatNote && <span className="text-red-500 font-semibold">{plan.threatNote}</span>}
              </div>
            </div>
          </div>
        </div>
        <div className="space-y-1.5">
          {visible.map((o, oi) => renderBossOption(o, `dboss-${plan.bossSlotIdx}-${oi}`))}
        </div>
        {plan.options.length > 6 && (
          <button
            type="button"
            onClick={() => setShowAllOpts((prev) => ({ ...prev, [plan.bossSlotIdx]: !showAll }))}
            className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            {showAll ? 'Show top 6' : `Show all ${plan.options.length} move/target options`}
          </button>
        )}
      </div>
    );
  };

  const renderPlayerDmgRow = (res: MoveCalcResult, key: string, targetLabel: string) => {
    const isExp = expandedKey === key;
    return (
      <div key={key} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] overflow-hidden">
        <button
          type="button"
          onClick={() => setExpandedKey(isExp ? null : key)}
          className="w-full p-2 text-left cursor-pointer space-y-1"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <TypeBadge type={data.types.find((t) => t.name.toLowerCase() === res.type.toLowerCase())} size="xs" />
              <span className="font-bold text-[var(--text-primary)] truncate">{res.moveName}</span>
              <span className="text-[9px] text-[var(--text-muted)]">→ {targetLabel}</span>
              {res.isSpread && (
                <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                  0.75×
                </span>
              )}
              {res.hitsAlly && (
                <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  Hits Ally
                </span>
              )}
            </div>
            <span className={cn('font-mono-num text-[10px] font-bold shrink-0', res.realCanOHKO ? 'text-red-500' : res.is2HKO ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--text-secondary)]')}>
              {res.category === 'Status' ? 'Status' : `${res.minPct}–${res.maxPct}%`}
            </span>
          </div>
          {res.category !== 'Status' && (
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                <div className={cn('h-full rounded-full', getDamageBarColor(res))} style={{ width: `${Math.min(100, res.maxPct)}%` }} />
              </div>
              <span className="text-[10px] font-mono-num text-[var(--text-muted)] shrink-0">{res.koText}</span>
            </div>
          )}
        </button>
        {isExp && res.category !== 'Status' && !res.isImmune && (
          <div className="px-2 pb-2 pt-1 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[10px] font-mono-num text-[var(--text-muted)] space-y-0.5">
            <div className="font-sans text-[var(--text-secondary)]">{res.desc}</div>
            <div className="break-all">16 Rolls: ({res.rolls.join(', ')})</div>
          </div>
        )}
      </div>
    );
  };

  const activePlayerAtk = playerTargetTab === 'p2' && analysis.player2Attacks ? analysis.player2Attacks : analysis.player1Attacks;
  const activePlayerMon = playerTargetTab === 'p2' && p2 ? p2 : p1;

  return (
    <div className="space-y-4">
      {/* 2v2 Active Field Selector */}
      <section className="surface rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-bold text-sm text-[var(--text-primary)] flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--accent)]" /> Doubles 2v2 Active Field
          </h2>
          <div className="flex items-center gap-2 text-[10px] font-semibold">
            {(p1FriendGuard || p2FriendGuard) && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <Shield className="w-3 h-3" /> Friend Guard active
              </span>
            )}
            <span className="text-[var(--text-muted)]">Spread moves use 0.75× power automatically</span>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {renderSlotCard(p1, 'player', 'Your Slot 1 (P1)', safeP1, playerTeam, onSelectP1, analysis.player1Attacks.spe, p1HH, () => setP1HH((v) => !v))}
            {p2 ? (
              renderSlotCard(p2, 'player', 'Your Slot 2 (P2)', safeP2, playerTeam, onSelectP2, analysis.player2Attacks?.spe || 0, p2HH, () => setP2HH((v) => !v))
            ) : (
              <div className="surface-2 rounded-xl p-4 flex items-center justify-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] text-center">
                Add a 2nd Pokémon to your team for full 2v2 Doubles calcs.
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {renderSlotCard(b1, 'boss', 'Boss Slot 1 (B1)', safeB1, bossTeam, onSelectB1, analysis.slotPlans.find((s) => s.bossSlotIdx === safeB1)?.spe || 0)}
            {b2 ? (
              renderSlotCard(b2, 'boss', 'Boss Slot 2 (B2)', safeB2, bossTeam, onSelectB2, analysis.slotPlans.find((s) => s.bossSlotIdx === safeB2)?.spe || 0)
            ) : (
              <div className="surface-2 rounded-xl p-4 flex items-center justify-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] text-center">
                This boss only has 1 Pokémon left (1v1 singles rules apply).
              </div>
            )}
          </div>
        </div>

        {analysis.partnerComboNote && (
          <div className="rounded-xl px-3 py-2 bg-amber-500/10 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
            <Brain className="w-4 h-4 shrink-0" />
            <span><strong>Partner Coordination:</strong> {analysis.partnerComboNote}</span>
          </div>
        )}
      </section>

      {/* Main Doubles Grid: Boss AI Picks + Player Attacks + Post-KO Switch-Ins */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {analysis.slotPlans.map(renderSlotPlan)}
          </div>

          {/* Your Moves vs Boss Pair */}
          <section className="surface rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="font-bold text-sm text-[var(--text-primary)] flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-emerald-500" /> Your Moves → Boss Pair
              </h2>
              {p2 && (
                <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setPlayerTargetTab('p1')}
                    className={cn('px-2.5 py-0.5 rounded cursor-pointer', playerTargetTab === 'p1' ? 'bg-emerald-600 text-white' : 'text-[var(--text-muted)]')}
                  >
                    P1: {p1.speciesName}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayerTargetTab('p2')}
                    className={cn('px-2.5 py-0.5 rounded cursor-pointer', playerTargetTab === 'p2' ? 'bg-sky-600 text-white' : 'text-[var(--text-muted)]')}
                  >
                    P2: {p2.speciesName}
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-red-500" /> {activePlayerMon.speciesName} → {b1.speciesName} (B1)
                </div>
                {activePlayerAtk.vsB1.length === 0 ? (
                  <div className="text-xs text-[var(--text-muted)] py-2">No moves configured.</div>
                ) : (
                  activePlayerAtk.vsB1.map((res, i) => renderPlayerDmgRow(res, `pd-b1-${playerTargetTab}-${i}`, b1.speciesName))
                )}
              </div>
              {b2 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-red-500" /> {activePlayerMon.speciesName} → {b2.speciesName} (B2)
                  </div>
                  {activePlayerAtk.vsB2.length === 0 ? (
                    <div className="text-xs text-[var(--text-muted)] py-2">No moves configured.</div>
                  ) : (
                    activePlayerAtk.vsB2.map((res, i) => renderPlayerDmgRow(res, `pd-b2-${playerTargetTab}-${i}`, b2.speciesName))
                  )}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Doubles Post-KO Switch-In Order (Summed vs P1 + P2) */}
        <aside className="xl:col-span-4 surface rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-bold text-xs text-[var(--text-primary)]">Doubles Post-KO Switch-In</h2>
            <div className="inline-flex rounded border border-[var(--border-subtle)] p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => onChangeSwitchViewMode('actual')}
                className={cn('px-2 py-0.5 rounded cursor-pointer', switchViewMode === 'actual' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-muted)]')}
              >
                v4.1
              </button>
              <button
                type="button"
                onClick={() => onChangeSwitchViewMode('theoretical')}
                className={cn('px-2 py-0.5 rounded cursor-pointer', switchViewMode === 'theoretical' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-muted)]')}
              >
                No-Bug
              </button>
            </div>
          </div>

          <p className="text-[10px] text-[var(--text-muted)] leading-snug">
            {switchViewMode === 'actual'
              ? 'RR v4.1 sums scores vs P1 & P2 using type chart only (Speed +14, Resists all +17, SE move -1; bench damage = 0 bug).'
              : 'Theoretical score adding +31 KO & +8 priority KO per active player slot.'}
          </p>

          <div className="space-y-2">
            {analysis.switchIns.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)] py-3 text-center">No benched boss Pokémon remaining.</div>
            ) : (
              analysis.switchIns
                .slice()
                .sort((a, b) =>
                  switchViewMode === 'actual'
                    ? b.actualScore - a.actualScore || b.index - a.index
                    : b.theoreticalScore - a.theoreticalScore || b.index - a.index,
                )
                .map((s) => {
                  const sp = getSp(s.mon);
                  const score = switchViewMode === 'actual' ? s.actualScore : s.theoreticalScore;
                  return (
                    <div key={s.index} className={cn('rounded-xl p-2.5 border space-y-1.5', s.skipped ? 'opacity-50 border-[var(--border-subtle)] bg-[var(--bg-surface-2)]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]')}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <PokemonSprite species={sp} alt={s.mon.speciesName} size={30} />
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-[var(--text-primary)] truncate">
                              #{s.index + 1} {s.mon.speciesName}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)]">Lv.{s.mon.level}{s.hazardDmg.pct > 0 ? ` · -${s.hazardDmg.pct}% haz` : ''}</div>
                          </div>
                        </div>
                        <span className={cn('font-mono-num text-xs font-extrabold px-2 py-0.5 rounded-lg shrink-0', s.skipped ? 'bg-slate-500/20 text-slate-500' : score >= 30 ? 'bg-[var(--accent)] text-white' : score >= 14 ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300' : 'bg-[var(--bg-surface)] text-[var(--text-secondary)]')}>
                          {s.skipped ? 'SKIP' : score}
                        </span>
                      </div>

                      {!s.skipped && (
                        <>
                          <div className="space-y-1">
                            {s.breakdowns.map((bd) => {
                              const reasons = switchViewMode === 'actual' ? bd.actualReasons : bd.theoReasons;
                              const delta = switchViewMode === 'actual' ? bd.actualDelta : bd.theoDelta;
                              return (
                                <div key={bd.playerLabel} className="text-[9px] flex flex-wrap items-center gap-1">
                                  <span className={cn('font-extrabold px-1 py-0.5 rounded', bd.playerLabel === 'P1' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-sky-500/15 text-sky-700 dark:text-sky-300')}>
                                    vs {bd.playerLabel} ({delta >= 0 ? `+${delta}` : delta})
                                  </span>
                                  {reasons.map((r, ri) => (
                                    <span key={ri} className={cn('px-1 py-0.5 rounded', r.delta > 0 ? 'bg-[var(--bg-surface)] text-[var(--text-secondary)]' : 'bg-red-500/10 text-red-500')}>
                                      {r.label} ({r.delta > 0 ? `+${r.delta}` : r.delta})
                                    </span>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                          {s.tieNote && <div className="text-[9px] text-amber-600 dark:text-amber-400 font-semibold">{s.tieNote}</div>}
                          {s.removalOverride && <div className="text-[9px] text-sky-600 dark:text-sky-400 font-semibold">Hazard removal override eligible</div>}
                          <div className="flex gap-1 pt-0.5">
                            <button
                              type="button"
                              onClick={() => onSelectB1(s.index)}
                              className="px-2 py-0.5 rounded text-[9px] font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              Send to B1
                            </button>
                            {b2 && (
                              <button
                                type="button"
                                onClick={() => onSelectB2(s.index)}
                                className="px-2 py-0.5 rounded text-[9px] font-bold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] cursor-pointer"
                              >
                                Send to B2
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
