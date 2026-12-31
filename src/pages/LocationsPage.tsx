import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, ChevronDown, Copy, MapPin, Moon, Search, Star, Sun } from 'lucide-react';
import { useAtlas, type EncounterStatus } from '../context/AtlasContext';
import { getCrossRefs } from '../lib/data';
import { cn, compareLocations, isPostgameLocation, isSpecialMiscLocation, matchesLocation, normalizeText, slugRoute, unslugRoute } from '../lib/utils';
import { ItemSprite, PokemonSprite } from '../components/ui';

type LocTab = 'areas' | 'raids' | 'special' | 'mystery' | 'unobtainables';

export const LocationsPage: React.FC = () => {
  const { name } = useParams<{ name: string }>();
  const { data, tracker, setEncounterLog } = useAtlas();
  const [tab, setTab] = useState<LocTab>('areas');
  const [query, setQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<'All' | 'Day' | 'Night'>('All');
  const [methodFilter, setMethodFilter] = useState<string>('All');
  const [expandedDrops, setExpandedDrops] = useState<Set<string>>(() => new Set());
  const [openRaidLocs, setOpenRaidLocs] = useState<Set<string>>(() => new Set());
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    setTimeFilter('All');
    setMethodFilter('All');
    setExpandedDrops(new Set());
  }, [name]);

  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  if (!data || !refs) return null;

  const toggleDrops = (key: string) => {
    setExpandedDrops((prev) => {
      const n = new Set(prev);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
  };

  const toggleRaidLoc = (loc: string) => {
    setOpenRaidLocs((prev) => {
      const n = new Set(prev);
      if (n.has(loc)) n.delete(loc);
      else n.add(loc);
      return n;
    });
  };

  if (name) {
    const rawName = unslugRoute(name);
    const encs = data.locations.filter((e) => e.location.toLowerCase() === rawName.toLowerCase());
    const locName = encs[0]?.location ?? rawName;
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
      new Map(encs.map((e) => [e.pokemon, e.speciesId])).entries(),
    );
    if (log && !uniqueSpecies.some(([nm]) => nm === log.pokemon)) {
      uniqueSpecies.unshift([log.pokemon, log.speciesId]);
    }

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
                {encs.length} {encs.length === 1 ? 'encounter' : 'encounters'} · {tmsHere.length} {tmsHere.length === 1 ? 'TM' : 'TMs'} · {itemsHere.length} {itemsHere.length === 1 ? 'item' : 'items'} · {tutorsHere.length} {tutorsHere.length === 1 ? 'tutor' : 'tutors'}
              </p>
            </div>

            <div className="surface-2 rounded-xl p-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Encounter:
              </span>
              <select
                value={log?.pokemon || ''}
                aria-label={`Select encounter for ${locName}`}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return setEncounterLog(locName, null);
                  const found = uniqueSpecies.find(([n]) => n === val);
                  setEncounterLog(locName, {
                    pokemon: val,
                    speciesId: found?.[1],
                    status: log?.status || 'caught',
                    nickname: log?.nickname || '',
                    shiny: log?.shiny,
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
                <>
                  <select
                    value={log.status}
                    aria-label="Encounter status"
                    onChange={(e) =>
                      setEncounterLog(locName, { ...log, status: e.target.value as EncounterStatus })
                    }
                    className="px-2 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs capitalize"
                  >
                    <option value="party">Party</option>
                    <option value="caught">Caught</option>
                    <option value="alive">Alive</option>
                    <option value="boxed">Boxed</option>
                    <option value="dead">Dead</option>
                    <option value="missed">Missed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setEncounterLog(locName, { ...log, shiny: !log.shiny })}
                    title="Toggle shiny"
                    className={cn(
                      'px-2 py-1 rounded-md border text-xs font-bold cursor-pointer',
                      log.shiny ? 'bg-amber-500/20 text-amber-500 border-amber-500/40' : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)]',
                    )}
                  >
                    ★
                  </button>
                </>
              )}
            </div>
          </div>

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

        <section className="surface rounded-2xl p-5 overflow-x-auto">
          {visibleEncs.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)] space-y-2">
              <p>{encs.length === 0 ? 'No encounters found for this location.' : 'No encounters match the selected filters.'}</p>
              {encs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTimeFilter('All');
                    setMethodFilter('All');
                  }}
                  className="text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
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
                  const dropKey = `detail-${i}`;
                  const showAll = expandedDrops.has(dropKey);
                  const drops = e.drops ?? [];
                  const visibleDrops = showAll ? drops : drops.slice(0, 6);
                  return (
                    <tr key={i} className="hover:bg-[var(--bg-surface-2)]/60">
                      <td className="py-2 pr-4">
                        {sp ? (
                          <Link
                            to={`/pokedex/${sp.id}`}
                            className="inline-flex items-center gap-2 font-bold text-[var(--text-primary)] hover:text-[var(--accent)]"
                          >
                            <PokemonSprite species={sp} alt={e.pokemon} size={32} />
                            {e.pokemon}
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-2 font-bold text-[var(--text-primary)]">
                            <PokemonSprite alt={e.pokemon} size={32} />
                            {e.pokemon}
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-4">{e.method}{e.stars ? ` ${e.stars}` : ''}</td>
                      <td className="py-2 pr-4">{e.time || 'All'}</td>
                      <td className="py-2 pr-4 font-mono-num">{e.rarity || '—'}</td>
                      <td className="py-2 pr-4 font-mono-num">{e.level || '—'}</td>
                      <td className="py-2 text-[var(--text-secondary)]">
                        {drops.length > 0 ? (
                          <div className="flex flex-wrap gap-1 items-center">
                            {visibleDrops.map((d, di) => (
                              <span key={`${d.item}-${d.rate}-${di}`} className="px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[10px]">
                                {d.item} ({d.rate})
                              </span>
                            ))}
                            {drops.length > 6 && (
                              <button
                                type="button"
                                onClick={() => toggleDrops(dropKey)}
                                className="text-[10px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                              >
                                {showAll ? 'Show less' : `+${drops.length - 6} more`}
                              </button>
                            )}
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
          )}
        </section>

        {(tmsHere.length > 0 || itemsHere.length > 0 || tutorsHere.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {tmsHere.length > 0 && (
              <section className="surface rounded-2xl p-5 space-y-2.5">
                <h2 className="text-base font-bold">TMs Here ({tmsHere.length})</h2>
                {tmsHere.map((tm) => (
                  <div key={tm.tm} className="text-xs p-2.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                    <span className="font-mono-num font-bold text-[var(--accent)]">{tm.tm}</span>{' '}
                    <Link to={tm.moveId ? `/moves/${tm.moveId}` : `/items?tab=tms&q=${encodeURIComponent(tm.tm)}`} className="font-bold hover:underline">
                      {tm.move}
                    </Link>
                    <p className="text-[var(--text-muted)] mt-0.5">{tm.location}</p>
                  </div>
                ))}
              </section>
            )}
            {tutorsHere.length > 0 && (
              <section className="surface rounded-2xl p-5 space-y-2.5">
                <h2 className="text-base font-bold">Move Tutors ({tutorsHere.length})</h2>
                {tutorsHere.map((tut, idx) => (
                  <div key={idx} className="text-xs p-2.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{tut.npc}</span>
                      {tut.cost && <span className="font-mono-num text-[10px] font-semibold text-[var(--text-muted)]">{tut.cost}</span>}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {tut.moves.map((m) =>
                        m.moveId ? (
                          <Link key={m.name} to={`/moves/${m.moveId}`} className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-medium hover:text-[var(--accent)]">
                            {m.name}
                          </Link>
                        ) : (
                          <span key={m.name} className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                            {m.name}
                          </span>
                        ),
                      )}
                    </div>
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
  const copyGift = (code: string) => {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1500);
    }).catch(() => {});
  };

  const statusBadgeStyle = (st: EncounterStatus) => {
    if (st === 'dead') return 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30';
    if (st === 'missed') return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
    if (st === 'boxed') return 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30';
    if (st === 'party') return 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/40';
    return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
  };

  const filteredAreas = refs.locationsList.filter(
    (l) => !q || normalizeText(l.name).includes(q) || l.encounters.some((e) => normalizeText(e.pokemon).includes(q)),
  );
  const filteredRaids = data.locations.filter(
    (e) => e.method === 'Raid Den' && (!q || normalizeText(e.location).includes(q) || normalizeText(e.pokemon).includes(q)),
  );
  const filteredSpecial = data.locations.filter(
    (e) =>
      ['Static / Special', 'Fossil', 'In-Game Trade', 'Gift', 'Egg Vendor', 'Game Corner'].includes(e.method) &&
      (!q || normalizeText(e.pokemon).includes(q) || normalizeText(e.location).includes(q) || normalizeText(e.notes || '').includes(q)),
  );
  const filteredMystery = data.locations.filter(
    (e) => e.method === 'Mystery Gift' && (!q || normalizeText(e.pokemon).includes(q) || normalizeText(e.code || '').includes(q)),
  );

  const renderAreaCard = (loc: (typeof filteredAreas)[number]) => {
    const log = tracker.encounters[loc.name];
    const postgame = isPostgameLocation(loc.name);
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
          <div className="min-w-0">
            <h2 className="font-bold text-sm text-[var(--text-primary)]">{loc.name}</h2>
            {postgame && (
              <span className="inline-block mt-0.5 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30">
                Postgame
              </span>
            )}
          </div>
          {log ? (
            <span className={cn('inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0', statusBadgeStyle(log.status))}>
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
            {[
              loc.tmCount > 0 ? `${loc.tmCount} TM${loc.tmCount === 1 ? '' : 's'}` : null,
              loc.itemCount > 0 ? `${loc.itemCount} item${loc.itemCount === 1 ? '' : 's'}` : null,
              loc.tutorCount > 0 ? `${loc.tutorCount} tutor${loc.tutorCount === 1 ? '' : 's'}` : null,
            ].filter(Boolean).join(' · ')}
          </div>
        )}
      </Link>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Locations &amp; Raid Dens</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Ordered by game progression (Main Story → Postgame Only → Special &amp; Form Changes), with Day/Night encounters, Raid Dens, trades, gifts &amp; Mystery Gifts.
        </p>
      </div>

      <div className="surface rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search route name or Pokémon..."
            aria-label="Search locations or Pokémon"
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
        filteredAreas.length === 0 ? (
          <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)]">No matching areas found.</div>
        ) : (() => {
          const mainAreas = filteredAreas.filter((l) => !isPostgameLocation(l.name) && !isSpecialMiscLocation(l.name));
          const postgameAreas = filteredAreas.filter((l) => isPostgameLocation(l.name));
          const miscAreas = filteredAreas.filter((l) => isSpecialMiscLocation(l.name));
          return (
            <div className="space-y-6">
              {mainAreas.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-extrabold uppercase tracking-widest text-[var(--text-secondary)]">
                      Main Story ({mainAreas.length})
                    </h2>
                    <span className="flex-1 h-px bg-[var(--border-subtle)]" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {mainAreas.map(renderAreaCard)}
                  </div>
                </section>
              )}
              {postgameAreas.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-extrabold uppercase tracking-widest text-purple-600 dark:text-purple-400">
                      Postgame Only — Sevii Islands &amp; Secret Areas ({postgameAreas.length})
                    </h2>
                    <span className="flex-1 h-px bg-purple-500/30" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {postgameAreas.map(renderAreaCard)}
                  </div>
                </section>
              )}
              {miscAreas.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-extrabold uppercase tracking-widest text-[var(--text-muted)]">
                      Special &amp; Form Changes ({miscAreas.length})
                    </h2>
                    <span className="flex-1 h-px bg-[var(--border-subtle)]" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {miscAreas.map(renderAreaCard)}
                  </div>
                </section>
              )}
            </div>
          );
        })()
      )}

      {tab === 'raids' && (() => {
        const grouped = new Map<string, typeof filteredRaids>();
        for (const enc of filteredRaids) {
          const arr = grouped.get(enc.location) ?? [];
          arr.push(enc);
          grouped.set(enc.location, arr);
        }
        const sortedLocs = Array.from(grouped.entries()).sort(([a], [b]) => compareLocations(a, b));
        if (sortedLocs.length === 0) {
          return <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)]">No matching Raid Dens found.</div>;
        }
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>{sortedLocs.length} raid den locations ({filteredRaids.length} encounters) — ordered by game progression</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setOpenRaidLocs(new Set(sortedLocs.map(([loc]) => loc)))}
                  className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Expand All
                </button>
                <button
                  type="button"
                  onClick={() => setOpenRaidLocs(new Set())}
                  className="font-semibold text-[var(--text-secondary)] hover:underline cursor-pointer"
                >
                  Collapse All
                </button>
              </div>
            </div>
            {sortedLocs.map(([locName, entries]) => {
              const isOpen = Boolean(q) || openRaidLocs.has(locName);
              const starsList = Array.from(new Set(entries.map((x) => x.stars || '★')));
              return (
                <section key={locName} className="surface rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleRaidLoc(locName)}
                    aria-expanded={isOpen}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-surface-2)]/60 transition cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <span className="font-bold text-sm sm:text-base text-[var(--text-primary)]">{locName}</span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-500">
                        <Star className="w-3.5 h-3.5 fill-amber-500" /> {starsList.join(' / ')}
                      </span>
                      <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                        {entries.length} Pokémon
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:flex items-center -space-x-1">
                        {entries.slice(0, 4).map((ent, idx) => {
                          const sp = ent.speciesId != null ? data.speciesById[ent.speciesId] : undefined;
                          return <PokemonSprite key={`${locName}-pv-${idx}`} species={sp} alt={ent.pokemon} size={28} />;
                        })}
                      </span>
                      <ChevronDown className={cn('w-4 h-4 text-[var(--text-muted)] transition-transform', isOpen && 'rotate-180')} />
                    </div>
                  </button>
                  {isOpen && (
                    <div className="p-4 pt-2 border-t border-[var(--border-subtle)] space-y-3">
                      <div className="flex items-center justify-end">
                        <Link
                          to={`/locations/${slugRoute(locName)}`}
                          className="text-xs font-semibold text-[var(--accent)] hover:underline"
                        >
                          Open full {locName} page →
                        </Link>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {entries.map((e, i) => {
                          const sp = e.speciesId != null ? data.speciesById[e.speciesId] : undefined;
                          const drops = e.drops ?? [];
                          const dropKey = `${locName}-${i}`;
                          const showAll = expandedDrops.has(dropKey);
                          const visibleDrops = showAll ? drops : drops.slice(0, 6);
                          return (
                            <div key={dropKey} className="surface-2 rounded-xl p-3.5 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                {sp ? (
                                  <Link to={`/pokedex/${sp.id}`} className="flex items-center gap-2.5 font-bold text-sm hover:text-[var(--accent)] min-w-0">
                                    <PokemonSprite species={sp} alt={e.pokemon} size={40} />
                                    <span className="truncate">{e.pokemon}</span>
                                  </Link>
                                ) : (
                                  <div className="flex items-center gap-2.5 font-bold text-sm min-w-0">
                                    <PokemonSprite alt={e.pokemon} size={40} />
                                    <span className="truncate">{e.pokemon}</span>
                                  </div>
                                )}
                                <span className="text-xs font-bold text-amber-500 shrink-0">{e.stars || '★'}</span>
                              </div>
                              {drops.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-1 items-center">
                                  {visibleDrops.map((d, di) => (
                                    <span key={`${d.item}-${d.rate}-${di}`} className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)]">
                                      {d.item} {d.rate}
                                    </span>
                                  ))}
                                  {drops.length > 6 && (
                                    <button
                                      type="button"
                                      onClick={() => toggleDrops(dropKey)}
                                      className="text-[10px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                                    >
                                      {showAll ? 'Less' : `+${drops.length - 6} more`}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        );
      })()}

      {tab === 'special' && (
        filteredSpecial.length === 0 ? (
          <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)]">No matching special encounters found.</div>
        ) : (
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
                {filteredSpecial.map((e, i) => {
                  const sp = e.speciesId != null ? data.speciesById[e.speciesId] : undefined;
                  return (
                    <tr key={i} className="hover:bg-[var(--bg-surface-2)]/60">
                      <td className="py-2 pr-4">
                        {sp ? (
                          <Link to={`/pokedex/${sp.id}`} className="inline-flex items-center gap-2 font-bold hover:text-[var(--accent)]">
                            <PokemonSprite species={sp} alt={e.pokemon} size={30} />
                            {e.pokemon}
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-2 font-bold">
                            <PokemonSprite alt={e.pokemon} size={30} />
                            {e.pokemon}
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-4 font-semibold">{e.method}</td>
                      <td className="py-2 pr-4">
                        <Link to={`/locations/${slugRoute(e.location)}`} className="text-[var(--accent)] hover:underline">
                          {e.location}
                        </Link>
                      </td>
                      <td className="py-2 text-[var(--text-secondary)]">{e.notes || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {tab === 'mystery' && (
        filteredMystery.length === 0 ? (
          <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)]">No matching Mystery Gifts found.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredMystery.map((e, i) => {
              const sp = e.speciesId != null ? data.speciesById[e.speciesId] : undefined;
              return (
                <div key={i} className="surface rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    {sp ? (
                      <Link to={`/pokedex/${sp.id}`} className="inline-flex items-center gap-2 font-bold hover:text-[var(--accent)]">
                        <PokemonSprite species={sp} alt={e.pokemon} size={40} />
                        {e.pokemon}
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-2 font-bold">{e.pokemon}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => e.code && copyGift(e.code)}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] font-mono-num text-xs font-bold cursor-pointer"
                      title="Copy code"
                    >
                      {e.code}
                      {copiedCode === e.code ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{e.notes}</p>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'unobtainables' && (
        <div className="surface rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold">Unobtainable Pokémon in v4.1</h2>
          <p className="text-xs text-[var(--text-muted)]">1,023 / 1,025 National Dex Pokémon are obtainable in Radical Red v4.1. These forms/species cannot be obtained:</p>
          <div className="flex flex-wrap gap-2">
            {data.unobtainables.map((u) => {
              const found = data.species.find((s) => normalizeText(s.key) === normalizeText(u) || normalizeText(s.displayName) === normalizeText(u));
              return found ? (
                <Link
                  key={u}
                  to={`/pokedex/${found.id}`}
                  className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30 text-xs font-bold transition"
                >
                  {u}
                </Link>
              ) : (
                <span key={u} className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 text-xs font-bold">
                  {u}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
