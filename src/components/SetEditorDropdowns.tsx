import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, Sparkles, X } from 'lucide-react';
import type { AtlasDataset, MoveEntry, SpeciesEntry } from '../types';
import { cn, formatMovePower, getFormsForSpecies, normalizeText } from '../lib/utils';
import { SplitBadge, TypeBadge } from './ui';

interface AbilityPickerProps {
  value: string;
  species?: SpeciesEntry;
  data: AtlasDataset;
  randomizerMode: boolean;
  onChange: (abilityName: string) => void;
  className?: string;
}

export const AbilityPicker: React.FC<AbilityPickerProps> = ({
  value,
  species,
  data,
  randomizerMode,
  onChange,
  className,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const ownAbilities = useMemo(() => {
    if (!species) return [];
    const seen = new Set<string>();
    const list: { id: number; name: string; hidden: boolean; desc: string }[] = [];
    for (const ab of species.abilities) {
      const entry = data.abilitiesById[ab.id];
      if (!entry) continue;
      const abName = ab.name || entry.name;
      const key = `${ab.id}:${abName}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ id: ab.id, name: abName, hidden: ab.hidden, desc: entry.description });
    }
    return list;
  }, [species, data.abilitiesById]);

  const q = normalizeText(query);
  const filteredOwn = useMemo(
    () => (!q ? ownAbilities : ownAbilities.filter((a) => normalizeText(a.name).includes(q) || normalizeText(a.desc).includes(q))),
    [ownAbilities, q],
  );

  const filteredAll = useMemo(() => {
    if (!randomizerMode) return [];
    const ownIds = new Set(ownAbilities.map((a) => a.id));
    return data.abilities
      .filter((a) => !ownIds.has(a.id) && (!q || normalizeText(a.name).includes(q) || normalizeText(a.description).includes(q)))
      .slice(0, 100);
  }, [randomizerMode, ownAbilities, data.abilities, q]);

  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-2 py-1.5 rounded-lg text-xs bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-1.5 text-left cursor-pointer transition"
      >
        <span className={cn('truncate', !value && 'text-[var(--text-muted)]')}>
          {value || 'Select ability...'}
        </span>
        <ChevronDown className={cn('w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute z-50 left-0 right-0 mt-1 min-w-[230px] surface rounded-xl shadow-2xl border border-[var(--border-strong)] overflow-hidden">
          <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (randomizerMode && query.trim()) {
                    pick(filteredOwn[0]?.name || filteredAll[0]?.name || query.trim());
                  } else if (filteredOwn[0]) {
                    pick(filteredOwn[0].name);
                  }
                }
              }}
              placeholder={randomizerMode ? 'Search or type any ability...' : 'Search abilities...'}
              className="flex-1 bg-transparent text-xs outline-none text-[var(--text-primary)]"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} className="text-[var(--text-muted)] cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border-subtle)]/40">
            {filteredOwn.length > 0 && (
              <>
                <div className="px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] bg-[var(--bg-surface-2)] sticky top-0">
                  {species?.displayName || 'Species'} Abilities ({filteredOwn.length})
                </div>
                {filteredOwn.map((a) => (
                  <button
                    key={`own-${a.id}`}
                    type="button"
                    onClick={() => pick(a.name)}
                    className={cn(
                      'w-full px-2.5 py-1.5 text-left hover:bg-[var(--bg-surface-2)] cursor-pointer space-y-0.5',
                      value.toLowerCase() === a.name.toLowerCase() && 'bg-[var(--accent-soft)]',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-bold text-xs text-[var(--text-primary)]">{a.name}</span>
                      <span
                        className={cn(
                          'text-[9px] font-bold uppercase px-1 py-0.5 rounded shrink-0',
                          a.hidden
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)]',
                        )}
                      >
                        {a.hidden ? 'Hidden' : 'Normal'}
                      </span>
                    </div>
                    {a.desc && <div className="text-[10px] text-[var(--text-muted)] line-clamp-1">{a.desc}</div>}
                  </button>
                ))}
              </>
            )}

            {randomizerMode && (
              <>
                {query.trim() && !data.abilities.some((a) => normalizeText(a.name) === q) && (
                  <button
                    type="button"
                    onClick={() => pick(query.trim())}
                    className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-[var(--accent)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                  >
                    Use custom &ldquo;{query.trim()}&rdquo;
                  </button>
                )}
                {filteredAll.length > 0 && (
                  <>
                    <div className="px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-purple-600 dark:text-purple-300 bg-purple-500/10 sticky top-0">
                      All Abilities — Randomizer ({filteredAll.length})
                    </div>
                    {filteredAll.map((a) => (
                      <button
                        key={`all-${a.id}`}
                        type="button"
                        onClick={() => pick(a.name)}
                        className="w-full px-2.5 py-1.5 text-left hover:bg-[var(--bg-surface-2)] cursor-pointer space-y-0.5"
                      >
                        <div className="font-semibold text-xs text-[var(--text-primary)]">{a.name}</div>
                        {a.description && <div className="text-[10px] text-[var(--text-muted)] line-clamp-1">{a.description}</div>}
                      </button>
                    ))}
                  </>
                )}
              </>
            )}

            {filteredOwn.length === 0 && (!randomizerMode || filteredAll.length === 0) && (
              <div className="px-3 py-3 text-center text-[11px] text-[var(--text-muted)]">
                {randomizerMode ? 'No matching abilities.' : 'No matching species ability (enable Randomizer for all abilities).'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

type LearnSource = 'levelup' | 'tm' | 'egg' | 'tutor' | 'all';

interface LearnMoveItem {
  move: MoveEntry;
  source: LearnSource;
  badge: string;
  level?: number;
}

interface MovePickerProps {
  value: string;
  species?: SpeciesEntry;
  data: AtlasDataset;
  randomizerMode: boolean;
  placeholder?: string;
  onChange: (moveName: string) => void;
  className?: string;
}

export const MovePicker: React.FC<MovePickerProps> = ({
  value,
  species,
  data,
  randomizerMode,
  placeholder = 'Move...',
  onChange,
  className,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Always pull learnset from base species if Mega-evolved or battle form with empty TM/Tutor lists
  const learnSpecies = useMemo(() => {
    if (!species) return undefined;
    if (species.isMega && species.preEvoId != null) {
      return data.speciesById[species.preEvoId] || species;
    }
    if (species.tmMoves.length === 0 && species.tutorMoves.length === 0) {
      const { base } = getFormsForSpecies(species, data);
      if (base && base.id !== species.id && (base.tmMoves.length > 0 || base.tutorMoves.length > 0 || base.levelupMoves.length > 0)) {
        return base;
      }
    }
    return species;
  }, [species, data]);

  const sections = useMemo(() => {
    const levelup: LearnMoveItem[] = [];
    const tm: LearnMoveItem[] = [];
    const egg: LearnMoveItem[] = [];
    const tutor: LearnMoveItem[] = [];
    const seen = new Set<number>();

    if (learnSpecies) {
      const sortedLv = [...learnSpecies.levelupMoves].sort((a, b) => a[1] - b[1]);
      for (const [mid, lv] of sortedLv) {
        if (seen.has(mid)) continue;
        const mv = data.movesById[mid];
        if (!mv) continue;
        seen.add(mid);
        levelup.push({ move: mv, source: 'levelup', badge: lv <= 1 ? 'Lv.1' : `Lv.${lv}`, level: lv });
      }
      for (const mid of learnSpecies.tmMoves) {
        if (seen.has(mid)) continue;
        const mv = data.movesById[mid];
        if (!mv) continue;
        seen.add(mid);
        tm.push({ move: mv, source: 'tm', badge: mv.tm || 'TM' });
      }
      for (const mid of learnSpecies.eggMoves) {
        if (seen.has(mid)) continue;
        const mv = data.movesById[mid];
        if (!mv) continue;
        seen.add(mid);
        egg.push({ move: mv, source: 'egg', badge: 'Egg' });
      }
      for (const mid of learnSpecies.tutorMoves) {
        if (seen.has(mid)) continue;
        const mv = data.movesById[mid];
        if (!mv) continue;
        seen.add(mid);
        tutor.push({ move: mv, source: 'tutor', badge: 'Tutor' });
      }
    }

    return { levelup, tm, egg, tutor, seen };
  }, [learnSpecies, data.movesById]);

  const q = normalizeText(query);
  const matchesMove = (item: LearnMoveItem) => {
    if (!q) return true;
    const typeName = data.typesById[item.move.type]?.name || '';
    return (
      normalizeText(item.move.name).includes(q) ||
      normalizeText(typeName).includes(q) ||
      normalizeText(item.badge).includes(q) ||
      normalizeText(item.source).includes(q)
    );
  };

  const fLv = sections.levelup.filter(matchesMove);
  const fTm = sections.tm.filter(matchesMove);
  const fEgg = sections.egg.filter(matchesMove);
  const fTutor = sections.tutor.filter(matchesMove);

  const fAll = useMemo(() => {
    if (!randomizerMode) return [];
    return data.moves
      .filter((m) => {
        if (sections.seen.has(m.id)) return false;
        if (!q) return true;
        const typeName = data.typesById[m.type]?.name || '';
        return normalizeText(m.name).includes(q) || normalizeText(typeName).includes(q);
      })
      .slice(0, 80)
      .map((move): LearnMoveItem => ({ move, source: 'all', badge: move.tm || 'Any' }));
  }, [randomizerMode, data.moves, data.typesById, sections.seen, q]);

  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
    setQuery('');
  };

  const renderRow = (item: LearnMoveItem) => {
    const mv = item.move;
    const badgeCls =
      item.source === 'levelup'
        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
        : item.source === 'tm'
          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
          : item.source === 'egg'
            ? 'bg-pink-500/15 text-pink-700 dark:text-pink-300'
            : item.source === 'tutor'
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'bg-purple-500/15 text-purple-600 dark:text-purple-300';
    return (
      <button
        key={`${item.source}-${mv.id}`}
        type="button"
        onClick={() => pick(mv.name)}
        className={cn(
          'w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-2)] cursor-pointer text-xs',
          value.toLowerCase() === mv.name.toLowerCase() && 'bg-[var(--accent-soft)]',
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={cn('font-mono-num text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 min-w-[40px] text-center', badgeCls)}>
            {item.badge}
          </span>
          <span className="font-semibold text-[var(--text-primary)] truncate">{mv.name}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <TypeBadge type={data.typesById[mv.type]} size="xs" />
          <SplitBadge split={mv.split} />
          <span className="font-mono-num text-[10px] text-[var(--text-muted)] w-7 text-right">
            {formatMovePower(mv.power)}
          </span>
        </div>
      </button>
    );
  };

  const firstLegal = fLv[0] || fTm[0] || fEgg[0] || fTutor[0] || fAll[0];
  const hasAnyLearnset = fLv.length + fTm.length + fEgg.length + fTutor.length > 0;

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-2 py-1.5 rounded-lg text-xs bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-1.5 text-left cursor-pointer transition"
      >
        <span className={cn('truncate', !value && 'text-[var(--text-muted)]')}>
          {value || placeholder}
        </span>
        <ChevronDown className={cn('w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute z-50 left-0 mt-1 w-[310px] sm:w-[340px] max-w-[calc(100vw-2rem)] surface rounded-xl shadow-2xl border border-[var(--border-strong)] overflow-hidden">
          <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (firstLegal) pick(firstLegal.move.name);
                  else if (randomizerMode && query.trim()) pick(query.trim());
                }
              }}
              placeholder={randomizerMode ? 'Search move, type, or type custom...' : 'Search move, type, TM, Egg, Tutor...'}
              className="flex-1 bg-transparent text-xs outline-none text-[var(--text-primary)]"
            />
            {value && (
              <button
                type="button"
                onClick={() => pick('')}
                className="text-[10px] font-semibold text-[var(--text-muted)] hover:text-red-500 cursor-pointer shrink-0"
                title="Clear move"
              >
                Clear
              </button>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)]/40">
            {fLv.length > 0 && (
              <>
                <div className="px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-[var(--bg-surface-2)] sticky top-0 z-10">
                  Level-Up ({fLv.length})
                </div>
                {fLv.map(renderRow)}
              </>
            )}
            {fTm.length > 0 && (
              <>
                <div className="px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300 bg-[var(--bg-surface-2)] sticky top-0 z-10">
                  TMs &amp; HMs ({fTm.length})
                </div>
                {fTm.map(renderRow)}
              </>
            )}
            {fEgg.length > 0 && (
              <>
                <div className="px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-pink-700 dark:text-pink-300 bg-[var(--bg-surface-2)] sticky top-0 z-10">
                  Egg Moves ({fEgg.length})
                </div>
                {fEgg.map(renderRow)}
              </>
            )}
            {fTutor.length > 0 && (
              <>
                <div className="px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300 bg-[var(--bg-surface-2)] sticky top-0 z-10">
                  Move Tutor ({fTutor.length})
                </div>
                {fTutor.map(renderRow)}
              </>
            )}

            {randomizerMode && (
              <>
                {query.trim() && !data.moves.some((m) => normalizeText(m.name) === q) && (
                  <button
                    type="button"
                    onClick={() => pick(query.trim())}
                    className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-[var(--accent)] hover:bg-[var(--bg-surface-2)] cursor-pointer"
                  >
                    Use custom &ldquo;{query.trim()}&rdquo;
                  </button>
                )}
                {fAll.length > 0 && (
                  <>
                    <div className="px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-purple-600 dark:text-purple-300 bg-purple-500/10 sticky top-0 z-10">
                      All Moves — Randomizer ({fAll.length})
                    </div>
                    {fAll.map(renderRow)}
                  </>
                )}
              </>
            )}

            {!hasAnyLearnset && (!randomizerMode || fAll.length === 0) && (
              <div className="px-3 py-3 text-center text-[11px] text-[var(--text-muted)]">
                {learnSpecies
                  ? randomizerMode
                    ? 'No matching moves.'
                    : 'Not in this Pokémon’s learnset (enable Randomizer for all moves).'
                  : 'Pick a species first to filter learnset.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface MegaToggleBarProps {
  species?: SpeciesEntry;
  data: AtlasDataset;
  onSelectSpecies: (target: SpeciesEntry) => void;
}

export const MegaToggleBar: React.FC<MegaToggleBarProps> = ({ species, data, onSelectSpecies }) => {
  const { base, megas, altForms } = useMemo(() => getFormsForSpecies(species, data), [species, data]);
  if (!base || (megas.length === 0 && altForms.length === 0)) return null;

  const getFormLabel = (s: SpeciesEntry, fallback: string) =>
    s.form || (s.displayName.match(/\(([^)]+)\)/)?.[1] ?? fallback);

  const totalExtra = megas.length + altForms.length;
  const baseLabel = base.form || (base.displayName.match(/\(([^)]+)\)/)?.[1] ?? 'Base');
  const isBaseActive = species?.id === base.id;
  const useDropdown = totalExtra > 4;

  if (useDropdown) {
    const allForms = [base, ...altForms, ...megas];
    const activeId = allForms.some((f) => f.id === species?.id) ? species!.id : base.id;
    return (
      <div className="flex items-center gap-1 pt-0.5">
        <Sparkles className="w-3 h-3 text-sky-500 shrink-0" />
        <select
          aria-label="Select form"
          value={activeId}
          onChange={(e) => {
            const target = allForms.find((f) => f.id === Number(e.target.value));
            if (target) onSelectSpecies(target);
          }}
          className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-sky-500 cursor-pointer"
        >
          {allForms.map((f) => (
            <option key={f.id} value={f.id}>
              {f.id === base.id ? baseLabel : getFormLabel(f, f.isMega ? 'Mega' : 'Core')}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1 pt-0.5">
      <Sparkles className={cn('w-3 h-3 shrink-0 mr-0.5', megas.length > 0 ? 'text-purple-500' : 'text-sky-500')} />
      <button
        type="button"
        onClick={() => onSelectSpecies(base)}
        className={cn(
          'px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer whitespace-nowrap',
          isBaseActive
            ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]'
            : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
        )}
      >
        {baseLabel}
      </button>
      {altForms.map((f) => {
        const active = species?.id === f.id;
        const label = getFormLabel(f, 'Core');
        return (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelectSpecies(f)}
            className={cn(
              'px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer whitespace-nowrap',
              active
                ? 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white border-sky-500 shadow-sm'
                : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30 hover:bg-sky-500/20',
            )}
          >
            {label}
          </button>
        );
      })}
      {megas.map((m) => {
        const active = species?.id === m.id;
        const label = getFormLabel(m, 'Mega');
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onSelectSpecies(m)}
            className={cn(
              'px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer whitespace-nowrap',
              active
                ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white border-purple-500 shadow-sm'
                : 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30 hover:bg-purple-500/20',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
};
