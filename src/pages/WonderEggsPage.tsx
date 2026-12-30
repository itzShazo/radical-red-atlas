import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Egg, Search } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { cn, normalizeText } from '../lib/utils';
import { PokemonSprite, TypeBadge } from '../components/ui';

export const WonderEggsPage: React.FC = () => {
  const { data } = useAtlas();
  const [poolIdx, setPoolIdx] = useState(0);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<number | 'all'>('all');

  if (!data) return null;
  const pools = data.wonderEggs.pools;
  const active = pools[poolIdx] ?? pools[0];
  const q = normalizeText(query);

  const entries = (active?.pokemon ?? []).filter((p) => {
    const sp = p.speciesId != null ? data.speciesById[p.speciesId] : undefined;
    if (typeFilter !== 'all' && (!sp || !sp.types.includes(typeFilter))) return false;
    if (q && !normalizeText(p.name).includes(q)) return false;
    return true;
  });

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
          {pools.map((p, i) => (
            <button
              key={p.name}
              type="button"
              onClick={() => setPoolIdx(i)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
                i === poolIdx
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
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter Pokémon in pool..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <select
            value={typeFilter === 'all' ? 'all' : String(typeFilter)}
            onChange={(e) => setTypeFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          >
            <option value="all">All Types</option>
            {data.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {entries.map((p, i) => {
          const sp = p.speciesId != null ? data.speciesById[p.speciesId] : undefined;
          return (
            <Link
              key={`${p.name}-${i}`}
              to={sp ? `/pokedex/${sp.id}` : '#'}
              className="surface rounded-xl p-3 flex flex-col items-center text-center gap-1.5 hover:border-[var(--border-strong)] hover:-translate-y-0.5 transition"
            >
              <PokemonSprite species={sp} alt={p.name} size={48} />
              <span className="text-xs font-bold leading-tight">{p.name}</span>
              {sp && (
                <div className="flex gap-1 flex-wrap justify-center">
                  {sp.types.map((tid) => <TypeBadge key={tid} type={data.typesById[tid]} size="xs" />)}
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
};
