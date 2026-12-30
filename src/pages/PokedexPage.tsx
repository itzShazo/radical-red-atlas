import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, Footprints } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { cn, formatDexNum, matchesDexQuery, normalizeText } from '../lib/utils';
import { PokemonSprite, TypeBadge } from '../components/ui';

type FormFilter = 'all' | 'base' | 'sevii' | 'mega' | 'regional';
type SortKey = 'dex' | 'bst' | 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe' | 'name';

const PAGE_SIZE = 72;

export const PokedexPage: React.FC = () => {
  const { data } = useAtlas();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') || '';
  const typeParam = params.get('type');
  const typeFilter: number | 'all' = typeParam && typeParam !== 'all' ? Number(typeParam) : 'all';
  const type2Param = params.get('type2');
  const type2Filter: number | 'all' = type2Param && type2Param !== 'all' ? Number(type2Param) : 'all';
  const formFilter = (params.get('form') as FormFilter) || 'all';
  const abilityFilter = params.get('ability') || '';
  const moveFilter = params.get('move') || '';
  const eggGroupFilter = params.get('egg') || 'all';
  const onlyObtainable = params.get('obt') === '1';
  const onlyFollowers = params.get('fol') === '1';
  const onlyToxicAllowed = params.get('tox') === '1';
  const sortBy = (params.get('sort') as SortKey) || 'dex';
  const sortDesc = params.get('dir') === 'desc';
  const [limit, setLimit] = useState(PAGE_SIZE);

  const eggGroups = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    for (const s of data.species) for (const eg of s.eggGroups) set.add(eg);
    return Array.from(set).sort();
  }, [data]);

  const toxicAllowedSet = useMemo(() => {
    if (!data) return new Set<string>();
    return new Set(data.restrictions.bannedPokemon.map((p) => normalizeText(p)));
  }, [data]);

  const matchingMoveIds = useMemo(() => {
    if (!data || !moveFilter.trim()) return null;
    const mq = normalizeText(moveFilter);
    const exact = data.moves.filter((m) => normalizeText(m.name) === mq);
    if (exact.length > 0) return new Set(exact.map((m) => m.id));
    return new Set(data.moves.filter((m) => normalizeText(m.name).includes(mq)).map((m) => m.id));
  }, [data, moveFilter]);

  const updateParam = (key: string, val: string) => {
    setLimit(PAGE_SIZE);
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (val && val !== 'all' && val !== '0' && !(key === 'sort' && val === 'dex') && !(key === 'dir' && val === 'asc')) {
        n.set(key, val);
      } else {
        n.delete(key);
      }
      return n;
    }, { replace: true });
  };

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = normalizeText(query);
    const aq = normalizeText(abilityFilter);
    const list = data.species.filter((s) => {
      if (typeFilter !== 'all' && !s.types.includes(typeFilter)) return false;
      if (type2Filter !== 'all' && !s.types.includes(type2Filter)) return false;
      if (formFilter === 'sevii' && !s.isSevii) return false;
      if (formFilter === 'mega' && !s.isMega) return false;
      if (formFilter === 'regional' && !s.isRegional) return false;
      if (formFilter === 'base' && (s.isMega || s.isRegional)) return false;
      if (eggGroupFilter !== 'all' && !s.eggGroups.includes(eggGroupFilter)) return false;
      if (onlyObtainable && s.unobtainable) return false;
      if (onlyFollowers && !s.follower) return false;
      if (
        onlyToxicAllowed &&
        !toxicAllowedSet.has(normalizeText(s.key)) &&
        !toxicAllowedSet.has(normalizeText(s.displayName))
      ) {
        return false;
      }
      if (q) {
        const hit =
          matchesDexQuery(s.dexId, query) ||
          normalizeText(s.displayName).includes(q) ||
          normalizeText(s.key).includes(q);
        if (!hit) return false;
      }
      if (aq) {
        const hasAb = s.abilities.some((ab) => {
          const entry = data.abilitiesById[ab.id];
          if (!entry) return false;
          return (
            normalizeText(entry.name).includes(aq) ||
            (entry.aliases?.some((al) => normalizeText(al).includes(aq)) ?? false)
          );
        });
        if (!hasAb) return false;
      }
      if (matchingMoveIds !== null) {
        if (matchingMoveIds.size === 0) return false;
        const learns =
          s.levelupMoves.some(([mid]) => matchingMoveIds.has(mid)) ||
          s.tmMoves.some((mid) => matchingMoveIds.has(mid)) ||
          s.tutorMoves.some((mid) => matchingMoveIds.has(mid)) ||
          s.eggMoves.some((mid) => matchingMoveIds.has(mid));
        if (!learns) return false;
      }
      return true;
    });

    const statIdx: Partial<Record<SortKey, number>> = { hp: 0, atk: 1, def: 2, spe: 3, spa: 4, spd: 5 };
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'dex') cmp = a.dexId - b.dexId || a.id - b.id;
      else if (sortBy === 'name') cmp = a.displayName.localeCompare(b.displayName);
      else if (sortBy === 'bst') cmp = a.bst - b.bst;
      else if (statIdx[sortBy] != null) cmp = a.stats[statIdx[sortBy]!] - b.stats[statIdx[sortBy]!];
      return sortDesc ? -cmp : cmp;
    });
    return list;
  }, [
    data,
    query,
    typeFilter,
    type2Filter,
    formFilter,
    abilityFilter,
    eggGroupFilter,
    onlyObtainable,
    onlyFollowers,
    onlyToxicAllowed,
    toxicAllowedSet,
    matchingMoveIds,
    sortBy,
    sortDesc,
  ]);

  if (!data) return null;

  const shown = filtered.slice(0, limit);
  const hasFilters = Boolean(
    query ||
      abilityFilter ||
      moveFilter ||
      typeFilter !== 'all' ||
      type2Filter !== 'all' ||
      formFilter !== 'all' ||
      eggGroupFilter !== 'all' ||
      onlyObtainable ||
      onlyFollowers ||
      onlyToxicAllowed,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Pokédex</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {filtered.length.toLocaleString()} of {data.species.length.toLocaleString()} Pokémon forms in Radical Red v4.1.
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['all', 'base', 'regional', 'sevii', 'mega'] as FormFilter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => updateParam('form', f)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border transition cursor-pointer',
                formFilter === f
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-2)]',
              )}
            >
              {f === 'sevii' ? 'Seviian' : f}
            </button>
          ))}
        </div>
      </div>

      {/* Multi-Criteria Filters Bar */}
      <div className="surface rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={query}
              onChange={(e) => updateParam('q', e.target.value)}
              placeholder="Name or Dex # (#006)..."
              aria-label="Search Pokémon by name or Dex number"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          <input
            value={abilityFilter}
            onChange={(e) => updateParam('ability', e.target.value)}
            placeholder="Filter by ability..."
            aria-label="Filter Pokémon by ability"
            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          />

          <input
            list="rr-moves-datalist"
            value={moveFilter}
            onChange={(e) => updateParam('move', e.target.value)}
            placeholder="Learns move (e.g. Flip Turn)..."
            aria-label="Filter Pokémon by learnable move"
            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          />
          <datalist id="rr-moves-datalist">
            {data.moves.map((m) => (
              <option key={m.id} value={m.name} />
            ))}
          </datalist>

          <select
            value={eggGroupFilter}
            onChange={(e) => updateParam('egg', e.target.value)}
            aria-label="Filter by egg group"
            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          >
            <option value="all">All Egg Groups</option>
            {eggGroups.map((eg) => (
              <option key={eg} value={eg}>{eg}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
          <select
            value={typeFilter === 'all' ? 'all' : String(typeFilter)}
            onChange={(e) => updateParam('type', e.target.value)}
            aria-label="Filter Pokémon by primary type"
            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          >
            <option value="all">Type 1: Any</option>
            {data.types.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <select
            value={type2Filter === 'all' ? 'all' : String(type2Filter)}
            onChange={(e) => updateParam('type2', e.target.value)}
            aria-label="Filter Pokémon by secondary type"
            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          >
            <option value="all">Type 2: Any</option>
            {data.types.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <div className="flex items-center gap-2 lg:col-span-2 flex-wrap">
            <div className="flex items-center gap-2 flex-1 min-w-[180px]">
              <SlidersHorizontal className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              <select
                value={sortBy}
                aria-label="Sort Pokémon by"
                onChange={(e) => {
                  const next = e.target.value as SortKey;
                  setLimit(PAGE_SIZE);
                  setParams((p) => {
                    const n = new URLSearchParams(p);
                    if (next === 'dex') n.delete('sort');
                    else n.set('sort', next);
                    if (next !== 'dex' && next !== 'name') n.set('dir', 'desc');
                    else n.delete('dir');
                    return n;
                  }, { replace: true });
                }}
                className="flex-1 px-2.5 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
              >
                <option value="dex">Sort: Dex #</option>
                <option value="name">Sort: Name</option>
                <option value="bst">Sort: BST</option>
                <option value="hp">Sort: HP</option>
                <option value="atk">Sort: Atk</option>
                <option value="def">Sort: Def</option>
                <option value="spa">Sort: SpA</option>
                <option value="spd">Sort: SpD</option>
                <option value="spe">Sort: Spe</option>
              </select>
              <button
                type="button"
                onClick={() => updateParam('dir', sortDesc ? 'asc' : 'desc')}
                className="px-2.5 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs font-mono-num font-bold cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                aria-label={`Sort ${sortDesc ? 'ascending' : 'descending'}`}
                title="Toggle sort direction"
              >
                {sortDesc ? '↓' : '↑'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap gap-2">
            {[
              { key: 'obt', active: onlyObtainable, label: 'Obtainable Only' },
              { key: 'fol', active: onlyFollowers, label: 'Followers Only' },
              { key: 'tox', active: onlyToxicAllowed, label: 'Toxic/Seed Allowed (HC)' },
            ].map((pill) => (
              <button
                key={pill.key}
                type="button"
                aria-pressed={pill.active}
                onClick={() => updateParam(pill.key, pill.active ? '0' : '1')}
                className={cn(
                  'px-2.5 py-1 rounded-full text-xs font-semibold border transition cursor-pointer',
                  pill.active
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                )}
              >
                {pill.label}
              </button>
            ))}
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setLimit(PAGE_SIZE);
                setParams({}, { replace: true });
              }}
              className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Reset all filters
            </button>
          )}
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="surface rounded-xl py-16 text-center text-sm text-[var(--text-muted)] space-y-2">
          <p>No Pokémon match those filters.</p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setLimit(PAGE_SIZE);
                setParams({}, { replace: true });
              }}
              className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {shown.map((sp) => (
            <Link
              key={sp.id}
              to={`/pokedex/${sp.id}`}
              className="surface rounded-xl p-3.5 flex items-center gap-3 hover:border-[var(--border-strong)] hover:-translate-y-0.5 transition group"
            >
              <div className="relative p-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] shrink-0">
                <PokemonSprite species={sp} alt={sp.displayName} size={56} />
                {sp.follower && (
                  <span
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow"
                    title="Can follow you in the overworld"
                  >
                    <Footprints className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[11px] font-semibold text-[var(--text-muted)]">
                    {formatDexNum(sp.dexId)}
                  </span>
                  <span className="font-mono-num text-[11px] font-bold text-[var(--text-secondary)]">
                    BST {sp.bst}
                  </span>
                </div>
                <div className="font-bold text-sm text-[var(--text-primary)] truncate group-hover:text-[var(--accent)] transition">
                  {sp.displayName}
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  {sp.types.map((tid) => (
                    <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />
                  ))}
                  {sp.unobtainable && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-red-500/15 text-red-500 border border-red-500/30">
                      Unobtainable
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {sp.abilities.map((a) => data.abilitiesById[a.id]?.name).filter(Boolean).join(' · ')}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {filtered.length > limit && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setLimit((l) => l + PAGE_SIZE)}
            className="px-5 py-2.5 rounded-xl surface hover:border-[var(--border-strong)] text-sm font-semibold text-[var(--text-primary)] cursor-pointer transition"
          >
            Load more ({filtered.length - limit} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
