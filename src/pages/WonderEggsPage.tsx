import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Egg, Search } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { cn, normalizeText } from '../lib/utils';
import { PokemonSprite, TypeBadge } from '../components/ui';

export const WonderEggsPage: React.FC = () => {
  const { data } = useAtlas();
  const [params, setParams] = useSearchParams();

  if (!data) return null;
  const pools = data.wonderEggs.pools;
  const poolParam = params.get('pool') || '';
  const query = params.get('q') || '';
  const typeParam = params.get('type');
  const typeFilter: number | 'all' = typeParam && typeParam !== 'all' ? Number(typeParam) : 'all';

  const poolIdx = Math.max(
    0,
    pools.findIndex((p) => p.name.toLowerCase() === poolParam.toLowerCase()),
  );
  const active = pools[poolIdx] ?? pools[0];
  const q = normalizeText(query);

  const updateParam = (key: string, val: string) => {
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (val && val !== 'all') n.set(key, val);
      else n.delete(key);
      return n;
    }, { replace: true });
  };

  const matchPool = (pool: typeof active) =>
    (pool?.pokemon ?? []).filter((p) => {
      const sp = p.speciesId != null ? data.speciesById[p.speciesId] : undefined;
      if (typeFilter !== 'all' && (!sp || !sp.types.includes(typeFilter))) return false;
      if (q && !normalizeText(p.name).includes(q)) return false;
      return true;
    });

  const entries = matchPool(active);
  const otherMatches =
    entries.length === 0
      ? pools
          .map((p) => ({ name: p.name, count: matchPool(p).length }))
          .filter((x) => x.name !== active?.name && x.count > 0)
      : [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
          <Egg className="w-7 h-7 text-pink-500" /> Wonder Egg Pools
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Every Pokémon hatchable from the Pewter, Cerulean/Vermilion, Paldean, and Seviian Eggs in Radical Red v4.1.
        </p>
      </div>

      {data.wonderEggs.info.length > 0 && (
        <div className="surface rounded-xl p-4 space-y-1.5 text-xs text-[var(--text-secondary)]">
          {data.wonderEggs.info.map((line, i) => (
            <p key={i}>• {line}</p>
          ))}
        </div>
      )}

      <div className="surface rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {pools.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => updateParam('pool', p.name)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
                p.name === active?.name
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
              )}
            >
              {p.name} ({p.pokemon.length})
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={query}
              onChange={(e) => updateParam('q', e.target.value)}
              placeholder="Filter Pokémon in pool..."
              aria-label="Filter Pokémon in Wonder Egg pool"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <select
            value={typeFilter === 'all' ? 'all' : String(typeFilter)}
            aria-label="Filter Wonder Egg pool by type"
            onChange={(e) => updateParam('type', e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          >
            <option value="all">All Types</option>
            {data.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Showing {entries.length} of {active?.pokemon.length ?? 0} in {active?.name}</span>
          {(query || typeFilter !== 'all') && (
            <button
              type="button"
              onClick={() => setParams(poolParam ? { pool: poolParam } : {}, { replace: true })}
              className="text-[var(--accent)] font-semibold hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="surface rounded-xl py-12 px-4 text-center space-y-3 text-sm text-[var(--text-muted)]">
          <p>No matches in <strong>{active?.name}</strong>.</p>
          {otherMatches.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs">Found in:</span>
              {otherMatches.map((om) => (
                <button
                  key={om.name}
                  type="button"
                  onClick={() => updateParam('pool', om.name)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] text-xs font-semibold cursor-pointer"
                >
                  {om.name} ({om.count})
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {entries.map((p, i) => {
            const sp = p.speciesId != null ? data.speciesById[p.speciesId] : undefined;
            const inner = (
              <>
                <PokemonSprite species={sp} alt={p.name} size={48} />
                <span className="text-xs font-bold leading-tight">{p.name}</span>
                {sp && (
                  <div className="flex gap-1 flex-wrap justify-center">
                    {sp.types.map((tid) => <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />)}
                  </div>
                )}
              </>
            );
            return sp ? (
              <Link
                key={`${p.name}-${i}`}
                to={`/pokedex/${sp.id}`}
                className="surface rounded-xl p-3 flex flex-col items-center text-center gap-1.5 hover:border-[var(--border-strong)] hover:-translate-y-0.5 transition"
              >
                {inner}
              </Link>
            ) : (
              <div
                key={`${p.name}-${i}`}
                className="surface rounded-xl p-3 flex flex-col items-center text-center gap-1.5"
              >
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
