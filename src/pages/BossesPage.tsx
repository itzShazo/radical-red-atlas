import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, Calculator, Check, CheckCircle2, ChevronDown, Copy, ListOrdered, ShieldAlert, Sparkles, LayoutGrid } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import type { BossBattle } from '../types';
import { bossToShowdownPaste, cn, detectItemTab, formatBossLevel, getLevelCapForMode, normalizeText } from '../lib/utils';
import { ItemSprite, PokemonSprite, SpoilerGate, SplitBadge, TypeBadge } from '../components/ui';

const CATEGORIES = [
  'All',
  'Kanto Leaders',
  'Kanto Rematch',
  'Johto Leaders',
  'Rivals',
  'Team Rocket',
  'Mini Bosses',
  'Optional Bosses',
  'Indigo League',
  'Postgame',
];

function matchBossForOrder(
  entry: { name: string; location: string; mode: 'default' | 'hardcore' },
  bosses: BossBattle[],
): BossBattle | undefined {
  const modeBosses = bosses.filter((b) => b.mode === entry.mode);
  const nn = normalizeText(entry.name);
  const nl = normalizeText(entry.location);
  return (
    modeBosses.find(
      (b) => normalizeText(b.displayName).includes(nn) && nl && normalizeText(b.displayName).includes(nl),
    ) ||
    modeBosses.find((b) => normalizeText(b.name) === nn) ||
    modeBosses.find((b) => normalizeText(b.displayName).includes(nn))
  );
}

const BossTeamCard: React.FC<{ boss: BossBattle; expanded?: boolean }> = ({ boss, expanded = false }) => {
  const { data, hideSpoilers, revealedSpoilers, revealSpoiler, tracker, toggleBossBeaten } = useAtlas();
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'err'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!data) return null;

  const isBeaten = tracker.bossesBeaten.includes(boss.id);
  const isHidden = hideSpoilers && boss.spoiler && !revealedSpoilers.has(boss.id);

  const handleCopy = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    navigator.clipboard
      .writeText(bossToShowdownPaste(boss, data))
      .then(() => setCopyState('ok'))
      .catch(() => setCopyState('err'))
      .finally(() => {
        timerRef.current = window.setTimeout(() => setCopyState('idle'), 1700);
      });
  };

  return (
    <article
      className={cn(
        'surface rounded-2xl overflow-hidden transition',
        isBeaten && 'border-emerald-500/50',
      )}
    >
      <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
              {boss.category}
            </span>
            <span
              className={cn(
                'px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border',
                boss.mode === 'hardcore'
                  ? 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30'
                  : 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30',
              )}
            >
              {boss.mode}
            </span>
            {boss.spoiler && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                Spoiler
              </span>
            )}
          </div>
          <h2 className="text-lg font-extrabold text-[var(--text-primary)] leading-tight">
            {expanded ? (
              boss.displayName
            ) : (
              <Link to={`/bosses/${boss.id}`} className="hover:text-[var(--accent)] transition">
                {boss.displayName}
              </Link>
            )}
          </h2>
          {(boss.subtitle || boss.battleEffect) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {boss.subtitle && <span className="text-[var(--text-secondary)] font-medium">{boss.subtitle}</span>}
              {boss.battleEffect && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/25 font-semibold text-[11px]">
                  <ShieldAlert className="w-3 h-3" /> {boss.battleEffect}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          <Link
            to={`/calc/${boss.id}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--accent)] hover:text-white border border-[var(--accent)]/30 transition"
            title="Open boss in Battle & AI Calculator"
          >
            <Calculator className="w-3.5 h-3.5" />
            Calc
          </Link>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] transition cursor-pointer"
            title="Copy team in Showdown format"
          >
            {copyState === 'ok' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copyState === 'ok' ? 'Copied' : copyState === 'err' ? 'Copy failed' : 'Showdown'}
          </button>
          <button
            type="button"
            onClick={() => toggleBossBeaten(boss.id)}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
              isBeaten
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
            )}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {isBeaten ? 'Beaten' : 'Mark Beaten'}
          </button>
        </div>
      </div>

      <SpoilerGate
        id={boss.id}
        hidden={isHidden}
        label={`${boss.category} Team Spoiler`}
        onReveal={() => revealSpoiler(boss.id)}
      >
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {boss.team.map((mon, idx) => {
            const sp = mon.speciesId != null ? data.speciesById[mon.speciesId] : undefined;
            const evEntries = Object.entries(mon.evs).filter(([, v]) => v > 0);
            const itemTab = mon.item ? detectItemTab(mon.item) : 'overworld';
            return (
              <div
                key={`${mon.speciesName}-${idx}`}
                className="surface-2 rounded-xl p-3.5 space-y-2.5 flex flex-col"
              >
                <div className="flex items-start gap-3">
                  {sp ? (
                    <Link
                      to={`/pokedex/${sp.id}`}
                      className="p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0 hover:border-[var(--accent)] transition"
                    >
                      <PokemonSprite species={sp} alt={mon.speciesName} size={52} />
                    </Link>
                  ) : (
                    <div className="p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
                      <PokemonSprite alt={mon.speciesName} size={52} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      {sp ? (
                        <Link
                          to={`/pokedex/${sp.id}`}
                          className="font-bold text-sm text-[var(--text-primary)] hover:text-[var(--accent)] truncate transition"
                        >
                          {mon.speciesName}
                        </Link>
                      ) : (
                        <span className="font-bold text-sm text-[var(--text-primary)] truncate">{mon.speciesName}</span>
                      )}
                      <span className="font-mono-num text-xs font-bold text-[var(--accent)] shrink-0">
                        {formatBossLevel(mon.level)}
                      </span>
                    </div>
                    {sp && (
                      <div className="flex gap-1 flex-wrap">
                        {sp.types.map((tid) => (
                          <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />
                        ))}
                      </div>
                    )}
                    <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{mon.nature}</span>
                      <span>·</span>
                      {mon.abilityId ? (
                        <Link to={`/abilities/${mon.abilityId}`} className="font-medium hover:text-[var(--accent)] hover:underline">
                          {mon.ability}
                        </Link>
                      ) : (
                        <span>{mon.ability}</span>
                      )}
                    </div>
                  </div>
                </div>

                {mon.item && (
                  <div className="flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <ItemSprite name={mon.item} size={16} />
                    <Link
                      to={`/items?tab=${itemTab}&q=${encodeURIComponent(mon.item)}`}
                      className="font-medium text-[var(--text-primary)] hover:text-[var(--accent)] truncate"
                    >
                      @ {mon.item}
                    </Link>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-1 pt-0.5">
                  {mon.moves.map((mvName, mi) => {
                    const mid = mon.moveIds[mi];
                    const mv = mid != null ? data.movesById[mid] : undefined;
                    if (mv) {
                      return (
                        <Link
                          key={`${mvName}-${mi}`}
                          to={`/moves/${mv.id}`}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-xs transition"
                        >
                          <span className="font-medium truncate">{mvName}</span>
                          <span className="flex items-center gap-1 shrink-0">
                            <TypeBadge type={data.typesById[mv.type]} size="xs" />
                            <SplitBadge split={mv.split} />
                          </span>
                        </Link>
                      );
                    }
                    return (
                      <div
                        key={`${mvName}-${mi}`}
                        className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                      >
                        <span className="font-medium truncate">{mvName}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-1 border-t border-[var(--border-subtle)] mt-auto flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono-num text-[var(--text-muted)]">
                  <span>
                    {evEntries.length
                      ? `EVs: ${evEntries.map(([k, v]) => `${v} ${k.toUpperCase()}`).join(' / ')}`
                      : boss.mode === 'hardcore'
                        ? 'Min Grinding (0 EVs)'
                        : 'No EVs listed'}
                  </span>
                  {mon.speedStat && (
                    <span className="font-bold text-[var(--text-secondary)]">
                      Spe {mon.speedStat}
                      {mon.extraSpeed ? ` · ${mon.extraSpeed}` : ''}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </SpoilerGate>
    </article>
  );
};

export const BossesPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data, mode, tracker, toggleBossBeaten } = useAtlas();
  const [view, setView] = useState<'cards' | 'timeline'>('cards');
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [modeOverride, setModeOverride] = useState<'auto' | 'default' | 'hardcore'>('auto');
  const [showOptional, setShowOptional] = useState(true);
  const [expandedOrderIdx, setExpandedOrderIdx] = useState<number | null>(null);
  const [limit, setLimit] = useState(24);

  const activeBossMode: 'default' | 'hardcore' =
    modeOverride === 'auto' ? (mode === 'hardcore' ? 'hardcore' : 'default') : modeOverride;

  const capMode = modeOverride === 'auto' ? mode : modeOverride;

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = normalizeText(query);
    return data.bosses.filter((b) => {
      if (b.mode !== activeBossMode) return false;
      if (category !== 'All' && b.category !== category) return false;
      if (q) {
        const hit =
          normalizeText(b.displayName).includes(q) ||
          normalizeText(b.category).includes(q) ||
          (b.subtitle && normalizeText(b.subtitle).includes(q)) ||
          b.team.some((m) => normalizeText(m.speciesName).includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [data, activeBossMode, category, query]);

  const timelineGroups = useMemo(() => {
    if (!data) return [];
    const q = normalizeText(query);
    const items = data.trainerOrder
      .filter((t) => t.mode === activeBossMode)
      .filter((t) => showOptional || !t.optional)
      .filter((t) => !q || normalizeText(t.name).includes(q) || normalizeText(t.location).includes(q))
      .map((t, i) => ({
        ...t,
        idx: i,
        matchedBoss: matchBossForOrder(t, data.bosses),
      }));

    const groups: { capLabel: string; capNum: number | null; items: typeof items }[] = [];
    for (const item of items) {
      const capNum = item.levelCap ?? null;
      const adjusted = capNum != null && capMode === 'easy' ? capNum + 3 : capNum;
      const label = adjusted != null ? `Level Cap ${adjusted}` : 'Progression Battles';
      const last = groups[groups.length - 1];
      if (last && last.capLabel === label) last.items.push(item);
      else groups.push({ capLabel: label, capNum: adjusted, items: [item] });
    }
    return groups;
  }, [data, activeBossMode, showOptional, query, capMode]);

  const nextUnbeatenIdx = useMemo(() => {
    for (const g of timelineGroups) {
      for (const it of g.items) {
        if (it.matchedBoss && !tracker.bossesBeaten.includes(it.matchedBoss.id)) {
          return it.idx;
        }
      }
    }
    return null;
  }, [timelineGroups, tracker.bossesBeaten]);

  if (!data) return null;

  if (id) {
    const boss = data.bosses.find((b) => b.id === id);
    if (!boss) {
      return (
        <div className="surface rounded-2xl p-10 text-center space-y-3">
          <p className="text-[var(--text-muted)]">Boss battle not found.</p>
          <Link to="/bosses" className="text-sm font-semibold text-[var(--accent)] hover:underline">
            ← Back to Bosses
          </Link>
        </div>
      );
    }
    const alts = data.bosses.filter(
      (b) =>
        b.mode !== boss.mode &&
        b.category === boss.category &&
        normalizeText(b.displayName) === normalizeText(boss.displayName),
    );
    const exactAlt = alts.find((b) => (b.subtitle || '') === (boss.subtitle || '')) ?? alts[0];
    const modeMismatch = boss.mode !== (mode === 'hardcore' ? 'hardcore' : 'default');

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/bosses" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--accent)] transition">
            <ArrowLeft className="w-4 h-4" /> Back to Bosses
          </Link>
          {exactAlt && (
            <Link
              to={`/bosses/${exactAlt.id}`}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition',
                modeMismatch
                  ? 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                  : 'surface hover:border-[var(--border-strong)]',
              )}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Switch to {exactAlt.mode === 'hardcore' ? 'Hardcore' : 'Default'} Version
            </Link>
          )}
        </div>
        {modeMismatch && (
          <div className="px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-300 font-medium">
            Viewing the <strong className="capitalize">{boss.mode}</strong> roster while global mode is set to <strong className="capitalize">{mode}</strong>.
          </div>
        )}
        <BossTeamCard boss={boss} expanded />
      </div>
    );
  }

  const shown = filtered.slice(0, limit);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Boss Guide</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Showing {activeBossMode === 'hardcore' ? 'Hardcore' : 'Default'} Mode battles.
            First Gym Cap: <strong className="font-mono-num">Lv. {getLevelCapForMode(data.guides.levelCaps[0], capMode)}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl surface-2">
            <button
              type="button"
              onClick={() => setView('cards')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer',
                view === 'cards' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]',
              )}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setView('timeline')}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer',
                view === 'timeline' ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]',
              )}
            >
              <ListOrdered className="w-3.5 h-3.5" /> Trainer Order
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl surface-2">
            {(['auto', 'default', 'hardcore'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeOverride(m)}
                className={cn(
                  'px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer',
                  modeOverride === m ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]',
                )}
              >
                {m === 'auto' ? `Auto (${activeBossMode})` : m}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="surface rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(24);
            }}
            placeholder={view === 'timeline' ? 'Search trainer name or location...' : 'Search boss name, city, or Pokémon on their team...'}
            aria-label="Search bosses"
            className="flex-1 min-w-[200px] px-3.5 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          />
          {view === 'timeline' && (
            <>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none px-2">
                <input type="checkbox" checked={showOptional} onChange={(e) => setShowOptional(e.target.checked)} />
                Show optional
              </label>
              {nextUnbeatenIdx != null && (
                <button
                  type="button"
                  onClick={() => {
                    document.getElementById(`order-${nextUnbeatenIdx}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] text-xs font-semibold cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" /> Next Unbeaten
                </button>
              )}
            </>
          )}
        </div>

        {view === 'cards' && (
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCategory(c);
                  setLimit(24);
                }}
                className={cn(
                  'px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer',
                  category === c
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                )}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      {view === 'timeline' ? (
        <div className="space-y-6">
          {timelineGroups.map((group) => (
            <section key={group.capLabel} className="space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[var(--accent)] text-white font-mono-num text-xs font-bold">
                  {group.capLabel}
                </span>
                <div className="flex-1 h-px bg-[var(--border-subtle)]" />
                <span className="text-[11px] font-mono-num text-[var(--text-muted)]">{group.items.length} battles</span>
              </div>

              <div className="space-y-2.5">
                {group.items.map((item) => {
                  const boss = item.matchedBoss;
                  const beaten = boss ? tracker.bossesBeaten.includes(boss.id) : false;
                  const isNext = item.idx === nextUnbeatenIdx;
                  const isOpen = expandedOrderIdx === item.idx && Boolean(boss);
                  return (
                    <div key={item.idx} id={`order-${item.idx}`} className="space-y-2">
                      <div
                        className={cn(
                          'surface rounded-xl p-3.5 flex items-center justify-between gap-2 transition',
                          beaten && 'border-emerald-500/45 bg-emerald-500/5',
                          isNext && !isOpen && 'ring-2 ring-[var(--accent)]/60',
                          isOpen && 'border-[var(--accent)]',
                        )}
                      >
                        {boss ? (
                          <button
                            type="button"
                            onClick={() => setExpandedOrderIdx((cur) => (cur === item.idx ? null : item.idx))}
                            aria-expanded={isOpen}
                            className="flex items-center justify-between gap-3 flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={cn('font-bold text-sm truncate', isOpen ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]')}>
                                  {item.name}
                                </span>
                                {item.optional && (
                                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[9px] font-bold uppercase text-[var(--text-muted)]">
                                    Optional
                                  </span>
                                )}
                                {isNext && (
                                  <span className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[9px] font-bold uppercase">
                                    Next
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] truncate">
                                {item.location} · {boss.team.length} mons
                                {boss.battleEffect ? ` · ${boss.battleEffect}` : ''}
                              </div>
                            </div>
                            <ChevronDown className={cn('w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform', isOpen && 'rotate-180 text-[var(--accent)]')} />
                          </button>
                        ) : (
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-sm text-[var(--text-primary)] truncate">{item.name}</span>
                              {item.optional && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[9px] font-bold uppercase text-[var(--text-muted)]">
                                  Optional
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">{item.location}</div>
                          </div>
                        )}
                        {boss && (
                          <button
                            type="button"
                            onClick={() => toggleBossBeaten(boss.id)}
                            aria-label={`Mark ${item.name} beaten`}
                            className={cn(
                              'p-1.5 rounded-lg border shrink-0 cursor-pointer transition',
                              beaten
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/40'
                                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]',
                            )}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {isOpen && boss && (
                        <div className="pl-2 sm:pl-4">
                          <BossTeamCard boss={boss} expanded />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          {timelineGroups.length === 0 && (
            <div className="surface rounded-xl py-16 text-center text-sm text-[var(--text-muted)]">
              No trainers in order match your search.
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {shown.map((boss) => (
              <BossTeamCard key={boss.id} boss={boss} />
            ))}
            {shown.length === 0 && (
              <div className="surface rounded-xl py-16 text-center text-sm text-[var(--text-muted)]">
                No bosses match your search.
              </div>
            )}
          </div>

          {filtered.length > limit && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setLimit((l) => l + 24)}
                className="px-5 py-2.5 rounded-xl surface hover:border-[var(--border-strong)] text-sm font-semibold cursor-pointer"
              >
                Load more ({filtered.length - limit} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
