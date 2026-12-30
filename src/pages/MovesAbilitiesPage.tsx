import React, { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { getCrossRefs } from '../lib/data';
import { cn, formatMovePower, formatPriority, normalizeText } from '../lib/utils';
import { PokemonSprite, RestrictedBadge, SpoilerGate, SplitBadge, TypeBadge } from '../components/ui';

const MOVES_PAGE = 120;

export const MovesAbilitiesPage: React.FC = () => {
  const { data, mode } = useAtlas();
  const [params, setParams] = useSearchParams();
  const tab: 'moves' | 'abilities' = params.get('tab') === 'abilities' ? 'abilities' : 'moves';
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<number | 'all'>('all');
  const [splitFilter, setSplitFilter] = useState<number | 'all'>('all');
  const [onlyBanned, setOnlyBanned] = useState(false);
  const [limit, setLimit] = useState(MOVES_PAGE);

  if (!data) return null;
  const q = normalizeText(query);

  const setTab = (t: 'moves' | 'abilities') => {
    setLimit(MOVES_PAGE);
    setParams((p) => {
      const n = new URLSearchParams(p);
      n.set('tab', t);
      return n;
    }, { replace: true });
  };

  const moves = data.moves.filter((m) => {
    if (typeFilter !== 'all' && m.type !== typeFilter) return false;
    if (splitFilter !== 'all' && m.split !== splitFilter) return false;
    if (onlyBanned && !m.restrictedBanned) return false;
    if (q && !normalizeText(m.name).includes(q) && !normalizeText(m.description).includes(q) && !(m.tm && normalizeText(m.tm).includes(q))) {
      return false;
    }
    return true;
  });

  const abilities = data.abilities.filter((a) => {
    if (onlyBanned && !a.restrictedStatus) return false;
    if (q) {
      const hitAlias = a.aliases?.some((al) => normalizeText(al).includes(q));
      if (!normalizeText(a.name).includes(q) && !hitAlias && !normalizeText(a.description).includes(q)) return false;
    }
    return true;
  });

  const clearFilters = () => {
    setQuery('');
    setTypeFilter('all');
    setSplitFilter('all');
    setOnlyBanned(false);
    setLimit(MOVES_PAGE);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Moves &amp; Abilities</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Click any move or ability to inspect every Pokémon learner/holder, TM location, boss usage, and Restricted/Hardcore status.
          </p>
        </div>
        <div className="flex gap-1.5">
          {(['moves', 'abilities'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn(
                'px-3.5 py-1.5 rounded-lg text-xs font-semibold border capitalize cursor-pointer',
                tab === t
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
              )}
            >
              {t === 'moves' ? `Moves (${moves.length})` : `Abilities (${abilities.length})`}
            </button>
          ))}
        </div>
      </div>

      <div className="surface rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(MOVES_PAGE);
            }}
            placeholder={tab === 'moves' ? 'Search move name, TM #, or description...' : 'Search ability name, alias, or description...'}
            aria-label={tab === 'moves' ? 'Search moves' : 'Search abilities'}
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>
        {tab === 'moves' && (
          <>
            <select
              value={typeFilter === 'all' ? 'all' : String(typeFilter)}
              aria-label="Filter by move type"
              onChange={(e) => {
                setTypeFilter(e.target.value === 'all' ? 'all' : Number(e.target.value));
                setLimit(MOVES_PAGE);
              }}
              className="px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs"
            >
              <option value="all">All Types</option>
              {data.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <select
              value={splitFilter === 'all' ? 'all' : String(splitFilter)}
              aria-label="Filter by move category"
              onChange={(e) => {
                setSplitFilter(e.target.value === 'all' ? 'all' : Number(e.target.value));
                setLimit(MOVES_PAGE);
              }}
              className="px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs"
            >
              <option value="all">All Categories</option>
              <option value="0">Physical</option>
              <option value="1">Special</option>
              <option value="2">Status</option>
            </select>
          </>
        )}
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none">
          <input type="checkbox" checked={onlyBanned} onChange={(e) => { setOnlyBanned(e.target.checked); setLimit(MOVES_PAGE); }} />
          HC/Restricted only
        </label>
      </div>

      {tab === 'moves' ? (
        <div className="surface rounded-2xl p-4 overflow-x-auto space-y-3">
          {moves.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)] space-y-2">
              <p>No moves match your filters.</p>
              <button type="button" onClick={clearFilters} className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer">
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                    <th className="py-2 pr-3">Move</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Cat</th>
                    <th className="py-2 pr-3">Pow</th>
                    <th className="py-2 pr-3">Acc</th>
                    <th className="py-2 pr-3">PP</th>
                    <th className="py-2">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {moves.slice(0, limit).map((m) => (
                    <tr key={m.id} className="hover:bg-[var(--bg-surface-2)]/60">
                      <td className="py-2 pr-3 font-bold whitespace-nowrap">
                        <Link to={`/moves/${m.id}`} className="hover:text-[var(--accent)] hover:underline">
                          {m.name}
                        </Link>
                        {m.tm && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] font-mono-num text-[10px] text-[var(--accent)]">
                            {m.tm}
                          </span>
                        )}
                        {(mode === 'hardcore' || mode === 'restricted' || onlyBanned) && m.restrictedBanned && (
                          <span className="ml-1.5"><RestrictedBadge text={m.restrictedBanned} /></span>
                        )}
                      </td>
                      <td className="py-2 pr-3"><TypeBadge type={data.typesById[m.type]} size="xs" /></td>
                      <td className="py-2 pr-3"><SplitBadge split={m.split} /></td>
                      <td className="py-2 pr-3 font-mono-num">{formatMovePower(m.power)}</td>
                      <td className="py-2 pr-3 font-mono-num">{m.accuracy ? `${m.accuracy}%` : '—'}</td>
                      <td className="py-2 pr-3 font-mono-num">{m.pp}</td>
                      <td className="py-2 text-[var(--text-secondary)] max-w-md">{m.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {moves.length > limit && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setLimit((l) => l + MOVES_PAGE)}
                    className="px-4 py-2 rounded-lg surface-2 hover:bg-[var(--bg-surface-hover)] text-xs font-semibold cursor-pointer"
                  >
                    Load more ({moves.length - limit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : abilities.length === 0 ? (
        <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)] space-y-2">
          <p>No abilities match your filters.</p>
          <button type="button" onClick={clearFilters} className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer">
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {abilities.map((a) => (
            <Link
              key={a.id}
              to={`/abilities/${a.id}`}
              className="surface rounded-xl p-4 hover:border-[var(--border-strong)] transition space-y-1.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-sm">{a.name}</span>
                {a.restrictedStatus === 'banned' && <RestrictedBadge kind="banned" text="Banned (HC/Res)" />}
                {a.restrictedStatus === 'changed' && (
                  <RestrictedBadge kind="changed" text={`→ ${a.restrictedReplacement}`} />
                )}
              </div>
              {a.aliases && a.aliases.length > 0 && (
                <div className="text-[10px] font-medium text-[var(--text-muted)]">
                  Also known as: {a.aliases.join(', ')}
                </div>
              )}
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{a.description}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export const MoveDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data, mode, hideSpoilers, revealedSpoilers, revealSpoiler } = useAtlas();
  const [expandedSections, setExpandedSections] = useState<Set<string>>(() => new Set());
  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  if (!data || !refs) return null;
  const move = data.movesById[Number(id)];
  if (!move) {
    return (
      <div className="surface rounded-2xl p-10 text-center space-y-3">
        <p className="text-[var(--text-muted)]">Move not found.</p>
        <Link to="/moves" className="text-sm font-semibold text-[var(--accent)] hover:underline">← Back to Moves</Link>
      </div>
    );
  }
  const activeBossMode = mode === 'hardcore' ? 'hardcore' : 'default';
  const learners = refs.learnersByMove.get(move.id) ?? { level: [], tm: [], tutor: [], egg: [] };
  const allBossUsers = refs.bossesByMove.get(move.id) ?? [];
  const bossUsers = allBossUsers.filter((b) => b.boss.mode === activeBossMode);
  const otherModeCount = allBossUsers.length - bossUsers.length;

  const toggleSec = (label: string) =>
    setExpandedSections((prev) => {
      const n = new Set(prev);
      if (n.has(label)) n.delete(label);
      else n.add(label);
      return n;
    });

  return (
    <div className="space-y-5">
      <Link to="/moves" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--accent)]">
        <ArrowLeft className="w-4 h-4" /> Back to Moves &amp; Abilities
      </Link>

      <section className="surface rounded-2xl p-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <TypeBadge type={data.typesById[move.type]} size="md" />
          <SplitBadge split={move.split} />
          {move.tm && (
            <span className="px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-mono-num text-xs font-bold">
              {move.tm}
            </span>
          )}
          {move.restrictedBanned && <RestrictedBadge text={`Banned in HC/Res (${move.restrictedBanned})`} />}
        </div>
        <h1 className="text-3xl font-extrabold">{move.name}</h1>
        <p className="text-sm text-[var(--text-secondary)]">{move.description}</p>
        <div className="flex flex-wrap gap-6 text-xs pt-2 font-mono-num">
          <span><strong>Power:</strong> {formatMovePower(move.power)}</span>
          <span><strong>Accuracy:</strong> {move.accuracy ? `${move.accuracy}%` : '—'}</span>
          <span><strong>PP:</strong> {move.pp}</span>
          {move.priority !== 0 && <span><strong>Priority:</strong> {formatPriority(move.priority)}</span>}
          {move.secondaryEffectChance > 0 && <span><strong>Effect %:</strong> {move.secondaryEffectChance}%</span>}
        </div>
        {move.tmLocation && (
          <div className="mt-2 p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs">
            <strong className="text-[var(--accent)]">{move.tm} Location:</strong> {move.tmLocation}
          </div>
        )}
        {move.tutorLocations && move.tutorLocations.length > 0 && (
          <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs space-y-1">
            <strong className="text-emerald-500">Move Tutor(s):</strong>
            {move.tutorLocations.map((tl, i) => (
              <div key={i}>{tl.location} ({tl.npc}){tl.cost ? ` · ${tl.cost}` : ''}</div>
            ))}
          </div>
        )}
      </section>

      {bossUsers.length > 0 && (
        <section className="surface rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">Used by Bosses ({bossUsers.length} in {activeBossMode})</h2>
            {otherModeCount > 0 && (
              <span className="text-xs text-[var(--text-muted)]">+{otherModeCount} in {activeBossMode === 'hardcore' ? 'default' : 'hardcore'} mode</span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {bossUsers.slice(0, expandedSections.has('bosses') ? bossUsers.length : 24).map((bu, i) => {
              const hidden = hideSpoilers && bu.boss.spoiler && !revealedSpoilers.has(bu.boss.id);
              return (
                <SpoilerGate key={i} id={bu.boss.id} compact label={`${bu.boss.category} Spoiler`} hidden={hidden} onReveal={() => revealSpoiler(bu.boss.id)}>
                  <Link
                    to={`/bosses/${bu.boss.id}`}
                    className="block p-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-xs"
                  >
                    <div className="font-bold">{bu.boss.displayName}</div>
                    <div className="text-[var(--text-muted)]">{bu.speciesName} · {bu.boss.category}</div>
                  </Link>
                </SpoilerGate>
              );
            })}
          </div>
          {bossUsers.length > 24 && (
            <button
              type="button"
              onClick={() => toggleSec('bosses')}
              className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {expandedSections.has('bosses') ? 'Show fewer' : `Show all ${bossUsers.length} boss users`}
            </button>
          )}
        </section>
      )}

      {([
        ['By Level-Up', learners.level.map(([sid, lv]) => ({ sid, tag: lv === 0 ? 'Evo' : `Lv. ${lv}` }))],
        ['By TM/HM', learners.tm.map((sid) => ({ sid, tag: move.tm || 'TM' }))],
        ['By Tutor', learners.tutor.map((sid) => ({ sid, tag: 'Tutor' }))],
        ['By Egg Move', learners.egg.map((sid) => ({ sid, tag: 'Egg' }))],
      ] as [string, { sid: number; tag: string }[]][]).map(([label, list]) => {
        if (list.length === 0) return null;
        const open = expandedSections.has(label);
        const shown = open ? list : list.slice(0, 60);
        return (
          <section key={label} className="surface rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold">{label} ({list.length})</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
              {shown.map(({ sid, tag }) => {
                const sp = data.speciesById[sid];
                if (!sp) return null;
                return (
                  <Link
                    key={`${label}-${sid}`}
                    to={`/pokedex/${sid}`}
                    className="flex flex-col items-center p-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-center transition"
                  >
                    <PokemonSprite species={sp} alt={sp.displayName} size={42} />
                    <span className="text-[11px] font-bold truncate w-full">{sp.displayName}</span>
                    <span className="text-[10px] font-mono-num text-[var(--text-muted)]">{tag}</span>
                  </Link>
                );
              })}
            </div>
            {list.length > 60 && (
              <button
                type="button"
                onClick={() => toggleSec(label)}
                className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                {open ? 'Show first 60' : `Show all ${list.length} Pokémon`}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
};

export const AbilityDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data, mode, hideSpoilers, revealedSpoilers, revealSpoiler } = useAtlas();
  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  if (!data || !refs) return null;
  const ab = data.abilitiesById[Number(id)];
  if (!ab) {
    return (
      <div className="surface rounded-2xl p-10 text-center space-y-3">
        <p className="text-[var(--text-muted)]">Ability not found.</p>
        <Link to="/moves?tab=abilities" className="text-sm font-semibold text-[var(--accent)] hover:underline">← Back to Abilities</Link>
      </div>
    );
  }
  const activeBossMode = mode === 'hardcore' ? 'hardcore' : 'default';
  const bucket = refs.speciesByAbility.get(ab.id) ?? { normal: [], hidden: [] };
  const allBossUsers = refs.bossesByAbility.get(ab.id) ?? [];
  const bossUsers = allBossUsers.filter((b) => b.boss.mode === activeBossMode);
  const otherModeCount = allBossUsers.length - bossUsers.length;

  return (
    <div className="space-y-5">
      <Link to="/moves?tab=abilities" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--accent)]">
        <ArrowLeft className="w-4 h-4" /> Back to Abilities
      </Link>

      <section className="surface rounded-2xl p-6 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-extrabold">{ab.name}</h1>
          {ab.restrictedStatus === 'banned' && <RestrictedBadge kind="banned" text="Banned in HC/Restricted" />}
          {ab.restrictedStatus === 'changed' && (
            <RestrictedBadge kind="changed" text={`Replaced with ${ab.restrictedReplacement} (HC/Res)`} />
          )}
        </div>
        {ab.aliases && ab.aliases.length > 0 && (
          <p className="text-xs font-medium text-[var(--text-muted)]">Equivalent / also known as: {ab.aliases.join(', ')}</p>
        )}
        <p className="text-sm text-[var(--text-secondary)]">{ab.description}</p>
      </section>

      {bossUsers.length > 0 && (
        <section className="surface rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">Used by Bosses ({bossUsers.length} in {activeBossMode})</h2>
            {otherModeCount > 0 && (
              <span className="text-xs text-[var(--text-muted)]">+{otherModeCount} in {activeBossMode === 'hardcore' ? 'default' : 'hardcore'} mode</span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {bossUsers.map((bu, i) => {
              const hidden = hideSpoilers && bu.boss.spoiler && !revealedSpoilers.has(bu.boss.id);
              return (
                <SpoilerGate key={i} id={bu.boss.id} compact label={`${bu.boss.category} Spoiler`} hidden={hidden} onReveal={() => revealSpoiler(bu.boss.id)}>
                  <Link
                    to={`/bosses/${bu.boss.id}`}
                    className="block p-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-xs"
                  >
                    <div className="font-bold">{bu.boss.displayName}</div>
                    <div className="text-[var(--text-muted)]">{bu.speciesName} · {bu.boss.category}</div>
                  </Link>
                </SpoilerGate>
              );
            })}
          </div>
        </section>
      )}

      {([
        ['Standard Ability', bucket.normal],
        ['Hidden Ability', bucket.hidden],
      ] as [string, number[]][]).map(([label, ids]) =>
        ids.length > 0 ? (
          <section key={label} className="surface rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold">{label} ({ids.length})</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
              {ids.map((sid) => {
                const sp = data.speciesById[sid];
                if (!sp) return null;
                return (
                  <Link
                    key={`${label}-${sid}`}
                    to={`/pokedex/${sid}`}
                    className="flex flex-col items-center p-2.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-center transition"
                  >
                    <PokemonSprite species={sp} alt={sp.displayName} size={44} />
                    <span className="text-[11px] font-bold truncate w-full">{sp.displayName}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null,
      )}
    </div>
  );
};
