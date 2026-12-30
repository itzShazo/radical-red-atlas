import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MapPin, Moon, Search, Star, Sun } from 'lucide-react';
import { useAtlas, type EncounterStatus } from '../context/AtlasContext';
import { getCrossRefs } from '../lib/data';
import { cn, matchesLocation, normalizeText, slugRoute, unslugRoute } from '../lib/utils';
import { ItemSprite, PokemonSprite } from '../components/ui';

type LocTab = 'areas' | 'raids' | 'special' | 'mystery' | 'unobtainables';

export const LocationsPage: React.FC = () => {
  const { name } = useParams<{ name: string }>();
  const { data, tracker, setEncounterLog } = useAtlas();
  const [tab, setTab] = useState<LocTab>('areas');
  const [query, setQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<'All' | 'Day' | 'Night'>('All');
  const [methodFilter, setMethodFilter] = useState<string>('All');

  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  if (!data || !refs) return null;

  // Detail view for a specific location
  if (name) {
    const locName = unslugRoute(name);
    const encs = data.locations.filter((e) => e.location.toLowerCase() === locName.toLowerCase());
    const tmsHere = data.itemsGuide.tms.filter((t) => matchesLocation(t.location, locName));
    const itemsHere = data.itemsGuide.overworld.filter((i) => matchesLocation(i.location, locName));
    const tutorsHere = data.itemsGuide.tutors.filter((t) => matchesLocation(t.location, locName));
    const log = tracker.encounters[locName];

    const methods = Array.from(new Set(encs.map((e) => e.method)));
    const visibleEncs = encs.filter(
      (e) =>
        (timeFilter === 'All' || e.time === 'All' || e.time === timeFilter) &&
        (methodFilter === 'All' || e.method === methodFilter),
    );

    const uniqueSpecies = Array.from(
      new Map(encs.filter((e) => e.speciesId != null).map((e) => [e.pokemon, e.speciesId!])).entries(),
    );

    return (
      <div className="space-y-5">
        <Link to="/locations" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--accent)] transition">
          <ArrowLeft className="w-4 h-4" /> Back to Locations
        </Link>

        <section className="surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-500 mb-1">
                <MapPin className="w-3.5 h-3.5" /> Location Atlas
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{locName}</h1>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {encs.length} encounters · {tmsHere.length} TMs · {itemsHere.length} items · {tutorsHere.length} tutors
              </p>
            </div>

            {/* Inline Nuzlocke Encounter Tracker */}
            <div className="surface-2 rounded-xl p-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Encounter:
              </span>
              <select
                value={log?.pokemon || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return setEncounterLog(locName, null);
                  const found = uniqueSpecies.find(([n]) => n === val);
                  setEncounterLog(locName, {
                    pokemon: val,
                    speciesId: found?.[1],
                    status: log?.status || 'caught',
                    nickname: log?.nickname || '',
                  });
                }}
                className="px-2 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
              >
                <option value="">Not logged</option>
                {uniqueSpecies.map(([nm]) => (
                  <option key={nm} value={nm}>{nm}</option>
                ))}
              </select>
              {log && (
                <select
                  value={log.status}
                  onChange={(e) =>
                    setEncounterLog(locName, { ...log, status: e.target.value as EncounterStatus })
                  }
                  className="px-2 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs capitalize"
                >
                  <option value="caught">Caught</option>
                  <option value="alive">Alive</option>
                  <option value="boxed">Boxed</option>
                  <option value="dead">Dead</option>
                  <option value="missed">Missed</option>
                </select>
              )}
            </div>
          </div>

          {/* Method & Time Filters */}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-subtle)]">
            {(['All', 'Day', 'Night'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTimeFilter(t)}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer',
                  timeFilter === t
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
                )}
              >
                {t === 'Day' && <Sun className="w-3 h-3" />}
                {t === 'Night' && <Moon className="w-3 h-3" />}
                {t}
              </button>
            ))}
            <span className="h-4 w-px bg-[var(--border-subtle)] mx-1" />
            {['All', ...methods].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethodFilter(m)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer',
                  methodFilter === m
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </section>

        {/* Encounters Table */}
        <section className="surface rounded-2xl p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                <th className="py-2 pr-4">Pokémon</th>
                <th className="py-2 pr-4">Method</th>
                <th className="py-2 pr-4">Time</th>
                <th className="py-2 pr-4">Rarity</th>
                <th className="py-2 pr-4">Level</th>
                <th className="py-2">Notes / Drops</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {visibleEncs.map((e, i) => {
                const sp = e.speciesId != null ? data.speciesById[e.speciesId] : undefined;
                return (
                  <tr key={i} className="hover:bg-[var(--bg-surface-2)]/60">
                    <td className="py-2 pr-4">
                      <Link
                        to={sp ? `/pokedex/${sp.id}` : '#'}
                        className="inline-flex items-center gap-2 font-bold text-[var(--text-primary)] hover:text-[var(--accent)]"
                      >
                        <PokemonSprite species={sp} alt={e.pokemon} size={32} />
                        {e.pokemon}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{e.method}{e.stars ? ` ${e.stars}` : ''}</td>
                    <td className="py-2 pr-4">{e.time || 'All'}</td>
                    <td className="py-2 pr-4 font-mono-num">{e.rarity || '—'}</td>
                    <td className="py-2 pr-4 font-mono-num">{e.level || '—'}</td>
                    <td className="py-2 text-[var(--text-secondary)]">
                      {e.drops?.length ? (
                        <div className="flex flex-wrap gap-1">
                          {e.drops.slice(0, 6).map((d) => (
                            <span key={d.item} className="px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[10px]">
                              {d.item} ({d.rate})
                            </span>
                          ))}
                        </div>
                      ) : e.code ? (
                        <span>Code: <code className="font-mono-num font-bold text-[var(--accent)]">{e.code}</code></span>
                      ) : (
                        e.notes || '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* Cross-linked TMs / Items / Tutors */}
        {(tmsHere.length > 0 || itemsHere.length > 0 || tutorsHere.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {tmsHere.length > 0 && (
              <section className="surface rounded-2xl p-5 space-y-2.5">
                <h2 className="text-base font-bold">TMs Here ({tmsHere.length})</h2>
                {tmsHere.map((tm) => (
                  <div key={tm.tm} className="text-xs p-2.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                    <span className="font-mono-num font-bold text-[var(--accent)]">{tm.tm}</span>{' '}
                    <Link to={tm.moveId ? `/moves/${tm.moveId}` : '/items'} className="font-bold hover:underline">
                      {tm.move}
                    </Link>
                    <p className="text-[var(--text-muted)] mt-0.5">{tm.location}</p>
                  </div>
                ))}
              </section>
            )}
            {itemsHere.length > 0 && (
              <section className="surface rounded-2xl p-5 space-y-2.5">
                <h2 className="text-base font-bold">Items Here ({itemsHere.length})</h2>
                <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                  {itemsHere.map((it, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs p-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                      <ItemSprite name={it.item} size={18} />
                      <div>
                        <div className="font-semibold">{it.item}{it.qty ? ` [${it.qty}]` : ''}</div>
                        <div className="text-[var(--text-muted)]">{it.location}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    );
  }

  const q = normalizeText(query);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Locations &amp; Raid Dens</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Browse every route, cave, fishing spot, Safari Zone, Raid Den, static encounter, trade, gift, and Mystery Gift.
        </p>
      </div>

      <div className="surface rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search route name or Pokémon..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([
            ['areas', `All Areas (${refs.locationsList.length})`],
            ['raids', 'Raid Dens'],
            ['special', 'Statics / Fossils / Trades / Gifts'],
            ['mystery', 'Mystery Gift Codes'],
            ['unobtainables', `Unobtainable (${data.unobtainables.length})`],
          ] as [LocTab, string][]).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
                tab === k
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
              )}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {tab === 'areas' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {refs.locationsList
            .filter(
              (l) =>
                !q ||
                normalizeText(l.name).includes(q) ||
                l.encounters.some((e) => normalizeText(e.pokemon).includes(q)),
            )
            .map((loc) => {
              const log = tracker.encounters[loc.name];
              return (
                <Link
                  key={loc.name}
                  to={`/locations/${slugRoute(loc.name)}`}
                  className={cn(
                    'surface rounded-xl p-4 hover:border-[var(--border-strong)] hover:-translate-y-0.5 transition space-y-2',
                    log && 'border-emerald-500/40',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-bold text-sm text-[var(--text-primary)]">{loc.name}</h2>
                    {log ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> {log.pokemon}
                      </span>
                    ) : (
                      <span className="font-mono-num text-[11px] font-semibold text-[var(--text-muted)] shrink-0">
                        {loc.encounters.length}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {loc.methods.slice(0, 4).map((m) => (
                      <span key={m} className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                        {m}
                      </span>
                    ))}
                  </div>
                  {(loc.tmCount > 0 || loc.itemCount > 0 || loc.tutorCount > 0) && (
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {loc.tmCount > 0 && `${loc.tmCount} TM · `}
                      {loc.itemCount > 0 && `${loc.itemCount} items · `}
                      {loc.tutorCount > 0 && `${loc.tutorCount} tutors`}
                    </div>
                  )}
                </Link>
              );
            })}
        </div>
      )}

      {tab === 'raids' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.locations
            .filter(
              (e) =>
                e.method === 'Raid Den' &&
                (!q || normalizeText(e.location).includes(q) || normalizeText(e.pokemon).includes(q)),
            )
            .map((e, i) => {
              const sp = e.speciesId != null ? data.speciesById[e.speciesId] : undefined;
              return (
                <div key={i} className="surface rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link to={`/locations/${slugRoute(e.location)}`} className="text-xs font-bold text-[var(--accent)] hover:underline">
                      {e.location}
                    </Link>
                    <span className="text-xs font-bold text-amber-500 flex items-center gap-0.5">
                      <Star className="w-3 h-3 fill-amber-500" /> {e.stars || '★'}
                    </span>
                  </div>
                  <Link to={sp ? `/pokedex/${sp.id}` : '#'} className="flex items-center gap-2.5 font-bold text-sm hover:text-[var(--accent)]">
                    <PokemonSprite species={sp} alt={e.pokemon} size={40} />
                    {e.pokemon}
                  </Link>
                  {e.drops && e.drops.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {e.drops.slice(0, 6).map((d) => (
                        <span key={d.item} className="px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)]">
                          {d.item} {d.rate}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}

      {tab === 'special' && (
        <div className="surface rounded-2xl p-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                <th className="py-2 pr-4">Pokémon</th>
                <th className="py-2 pr-4">Method</th>
                <th className="py-2 pr-4">Location</th>
                <th className="py-2">Requirements / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {data.locations
                .filter(
                  (e) =>
                    ['Static / Special', 'Fossil', 'In-Game Trade', 'Gift', 'Egg Vendor', 'Game Corner'].includes(e.method) &&
                    (!q || normalizeText(e.pokemon).includes(q) || normalizeText(e.location).includes(q) || normalizeText(e.notes || '').includes(q)),
                )
                .map((e, i) => {
                  const sp = e.speciesId != null ? data.speciesById[e.speciesId] : undefined;
                  return (
                    <tr key={i} className="hover:bg-[var(--bg-surface-2)]/60">
                      <td className="py-2 pr-4">
                        <Link to={sp ? `/pokedex/${sp.id}` : '#'} className="inline-flex items-center gap-2 font-bold hover:text-[var(--accent)]">
                          <PokemonSprite species={sp} alt={e.pokemon} size={30} />
                          {e.pokemon}
                        </Link>
                      </td>
                      <td className="py-2 pr-4 font-semibold">{e.method}</td>
                      <td className="py-2 pr-4">{e.location}</td>
                      <td className="py-2 text-[var(--text-secondary)]">{e.notes || '—'}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'mystery' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.locations
            .filter((e) => e.method === 'Mystery Gift' && (!q || normalizeText(e.pokemon).includes(q) || normalizeText(e.code || '').includes(q)))
            .map((e, i) => {
              const sp = e.speciesId != null ? data.speciesById[e.speciesId] : undefined;
              return (
                <div key={i} className="surface rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Link to={sp ? `/pokedex/${sp.id}` : '#'} className="inline-flex items-center gap-2 font-bold hover:text-[var(--accent)]">
                      <PokemonSprite species={sp} alt={e.pokemon} size={40} />
                      {e.pokemon}
                    </Link>
                    <code className="px-2 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-mono-num text-xs font-bold">
                      {e.code}
                    </code>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{e.notes}</p>
                </div>
              );
            })}
        </div>
      )}

      {tab === 'unobtainables' && (
        <div className="surface rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold">Unobtainable Pokémon in v4.1</h2>
          <p className="text-xs text-[var(--text-muted)]">1,023 / 1,025 National Dex Pokémon are obtainable in Radical Red v4.1. These forms/species cannot be obtained:</p>
          <div className="flex flex-wrap gap-2">
            {data.unobtainables.map((u) => (
              <span key={u} className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 text-xs font-bold">
                {u}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
