import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Egg, Footprints, MapPin, Shield, Swords } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { getCrossRefs } from '../lib/data';
import { cn, computeTypeDefenses, formatDexNum, formatMovePower, normalizeText, slugRoute } from '../lib/utils';
import {
  ItemSprite,
  PokemonSprite,
  RestrictedBadge,
  SpoilerGate,
  SplitBadge,
  StatBar,
  TypeBadge,
} from '../components/ui';

type LearnTab = 'level' | 'tm' | 'tutor' | 'egg';

export const PokemonDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { data, mode, hideSpoilers, revealedSpoilers, revealSpoiler } = useAtlas();
  const [learnTab, setLearnTab] = useState<LearnTab>('level');
  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  useEffect(() => {
    setLearnTab('level');
  }, [id]);

  const sp = data && id ? data.speciesById[Number(id)] : undefined;

  const forms = useMemo(() => {
    if (!data || !sp) return [];
    return data.species.filter((s) => s.dexId === sp.dexId);
  }, [data, sp]);

  if (!data || !refs) return null;
  if (!sp) {
    return (
      <div className="surface rounded-2xl p-10 text-center space-y-3">
        <p className="text-[var(--text-muted)]">Pokémon not found.</p>
        <Link to="/pokedex" className="text-sm font-semibold text-[var(--accent)] hover:underline">
          ← Back to Pokédex
        </Link>
      </div>
    );
  }

  const defenses = computeTypeDefenses(sp.types, data.types);
  const weak4 = defenses.filter((d) => d.mult === 4);
  const weak2 = defenses.filter((d) => d.mult === 2);
  const res05 = defenses.filter((d) => d.mult === 0.5);
  const res025 = defenses.filter((d) => d.mult === 0.25);
  const immune = defenses.filter((d) => d.mult === 0);

  const encounters = refs.encountersBySpecies.get(sp.id) ?? [];
  const eggPools = refs.eggsBySpecies.get(sp.id) ?? [];
  const activeBossMode = mode === 'hardcore' ? 'hardcore' : 'default';
  const bossApps = (refs.bossesBySpecies.get(sp.id) ?? []).filter((b) => b.boss.mode === activeBossMode);
  const otherModeBossCount = (refs.bossesBySpecies.get(sp.id) ?? []).length - bossApps.length;

  const preEvo = sp.preEvoId ? data.speciesById[sp.preEvoId] : undefined;
  const hcPokeOverrides = (data.restrictions.pokemonAbilityChanges ?? []).filter((o) =>
    normalizeText(o.target).includes(normalizeText(sp.displayName)) ||
    normalizeText(o.target).includes(normalizeText(sp.name)),
  );
  const toxicAllowed = data.restrictions.bannedPokemon.some(
    (p) => normalizeText(p) === normalizeText(sp.key) || normalizeText(p) === normalizeText(sp.displayName),
  );

  // Deduplicate duplicate form labels (e.g. Unown x28)
  const formLabelCounts: Record<string, number> = {};
  for (const f of forms) {
    const lbl = f.form || 'Base';
    formLabelCounts[lbl] = (formLabelCounts[lbl] || 0) + 1;
  }
  const formSeen: Record<string, number> = {};

  const moveRows = (() => {
    if (learnTab === 'level') {
      return sp.levelupMoves
        .map(([mid, lv]) => ({ move: data.movesById[mid], extra: lv === 0 ? 'Evo' : `Lv. ${lv}` }))
        .filter((x) => x.move);
    }
    if (learnTab === 'tm') {
      return sp.tmMoves
        .map((mid) => data.movesById[mid])
        .filter(Boolean)
        .sort((a, b) => (a.tm || 'ZZZ').localeCompare(b.tm || 'ZZZ'))
        .map((move) => ({ move, extra: move.tm || 'TM' }));
    }
    if (learnTab === 'tutor') {
      return sp.tutorMoves
        .map((mid) => data.movesById[mid])
        .filter(Boolean)
        .map((move) => ({ move, extra: 'Tutor' }));
    }
    return sp.eggMoves
      .map((mid) => data.movesById[mid])
      .filter(Boolean)
      .map((move) => ({ move, extra: 'Egg' }));
  })();

  const [hp, atk, def, spe, spa, spd] = sp.stats;

  return (
    <div className="space-y-6">
      <Link to="/pokedex" className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--accent)] transition">
        <ArrowLeft className="w-4 h-4" /> Back to Pokédex
      </Link>

      <section className="surface rounded-2xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row gap-6 md:items-center">
          <div className="w-28 h-28 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 mx-auto md:mx-0">
            <PokemonSprite species={sp} alt={sp.displayName} size={96} />
          </div>

          <div className="flex-1 space-y-2.5 text-center md:text-left">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              <span className="font-mono-num text-sm font-bold text-[var(--text-muted)]">{formatDexNum(sp.dexId)}</span>
              {sp.types.map((tid) => (
                <TypeBadge key={tid} type={data.typesById[tid]} size="md" />
              ))}
              {sp.isSevii && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-500/15 text-teal-600 dark:text-teal-300 border border-teal-500/30">
                  Seviian Form
                </span>
              )}
              {sp.follower && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  <Footprints className="w-3 h-3" /> Follower
                </span>
              )}
              {(mode === 'hardcore' || mode === 'restricted') && toxicAllowed && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  Toxic / Leech Seed Allowed
                </span>
              )}
              {sp.unobtainable && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-500/15 text-red-500 border border-red-500/30">
                  Unobtainable in v4.1
                </span>
              )}
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight">{sp.displayName}</h1>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-5 gap-y-1 text-xs text-[var(--text-secondary)]">
              <span><strong>Egg Groups:</strong> {sp.eggGroups.length ? sp.eggGroups.join(', ') : 'Undiscovered'}</span>
              <span><strong>BST:</strong> <span className="font-mono-num font-bold text-[var(--text-primary)]">{sp.bst}</span></span>
              {sp.heldItems.length > 0 && (
                <span className="inline-flex items-center gap-1.5 flex-wrap">
                  <strong>Wild Held:</strong>
                  {sp.heldItems.map((it) => (
                    <span key={it} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                      <ItemSprite name={it} size={14} /> {it}
                    </span>
                  ))}
                </span>
              )}
            </div>
          </div>

          <a
            href="https://dex.radicalred.net"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--accent)] self-center md:self-start shrink-0"
          >
            RR Dex ↗
          </a>
        </div>

        {forms.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[var(--border-subtle)]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mr-1">Forms:</span>
            {forms.map((f) => {
              const baseLbl = f.form || 'Base';
              const dup = formLabelCounts[baseLbl] > 1;
              formSeen[baseLbl] = (formSeen[baseLbl] || 0) + 1;
              const label = dup ? `${baseLbl} ${formSeen[baseLbl]}` : baseLbl;
              return (
                <Link
                  key={f.id}
                  to={`/pokedex/${f.id}`}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-xs font-semibold border transition',
                    f.id === sp.id
                      ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                      : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                  )}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Base Stats</h2>
            <span className="font-mono-num text-xs font-bold text-[var(--text-muted)]">Total {sp.bst}</span>
          </div>
          <div className="space-y-2.5">
            <StatBar label="HP" value={hp} />
            <StatBar label="Atk" value={atk} />
            <StatBar label="Def" value={def} />
            <StatBar label="SpA" value={spa} />
            <StatBar label="SpD" value={spd} />
            <StatBar label="Spe" value={spe} />
          </div>
        </section>

        <div className="space-y-5">
          <section className="surface rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold">Abilities</h2>
            <div className="space-y-2.5">
              {sp.abilities.map((ab) => {
                const entry = data.abilitiesById[ab.id];
                if (!entry) return null;
                return (
                  <Link
                    key={ab.id}
                    to={`/abilities/${ab.id}`}
                    className="block p-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[var(--text-primary)]">{entry.name}</span>
                      {ab.hidden && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
                          Hidden
                        </span>
                      )}
                      {(mode === 'hardcore' || mode === 'restricted') && entry.restrictedStatus === 'banned' && (
                        <RestrictedBadge kind="banned" text="Banned (HC/Res)" />
                      )}
                      {(mode === 'hardcore' || mode === 'restricted') && entry.restrictedStatus === 'changed' && (
                        <RestrictedBadge kind="changed" text={`→ ${entry.restrictedReplacement}`} />
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">{entry.description}</p>
                  </Link>
                );
              })}
              {hcPokeOverrides.length > 0 && (mode === 'hardcore' || mode === 'restricted') && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-300">
                  <strong>HC/Restricted override:</strong>{' '}
                  {hcPokeOverrides.map((o) => `${o.target} → ${o.replacement}`).join(' · ')}
                </div>
              )}
            </div>
          </section>

          {(preEvo || sp.evolutions.length > 0) && (
            <section className="surface rounded-2xl p-5 space-y-3">
              <h2 className="text-base font-bold">Evolution Line</h2>
              <div className="space-y-2">
                {preEvo && (
                  <Link
                    to={`/pokedex/${preEvo.id}`}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition"
                  >
                    <PokemonSprite species={preEvo} alt={preEvo.displayName} size={36} />
                    <div className="text-xs">
                      <div className="text-[var(--text-muted)]">Evolves from</div>
                      <div className="font-bold text-[var(--text-primary)]">{preEvo.displayName}</div>
                    </div>
                  </Link>
                )}
                {sp.evolutions.map((evo) => {
                  const target = data.speciesById[evo.targetId];
                  return (
                    <Link
                      key={`${evo.targetId}-${evo.methodText}`}
                      to={`/pokedex/${evo.targetId}`}
                      className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition"
                    >
                      <ArrowRight className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <PokemonSprite species={target} alt={evo.targetName} size={36} />
                      <div className="text-xs min-w-0">
                        <div className="font-bold text-[var(--text-primary)]">{target?.displayName || evo.targetName}</div>
                        <div className="text-[var(--text-secondary)]">{evo.methodText}</div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>

      <section className="surface rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="text-base font-bold">Defensive Matchups</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {[
            { label: '4× Weak', list: weak4, cls: 'text-red-500' },
            { label: '2× Weak', list: weak2, cls: 'text-orange-500' },
            { label: '½× Resist', list: res05, cls: 'text-emerald-500' },
            { label: '¼× Resist', list: res025, cls: 'text-teal-500' },
            { label: 'Immune (0×)', list: immune, cls: 'text-sky-400' },
          ].map((g) => (
            <div key={g.label} className="surface-2 rounded-xl p-3 space-y-2">
              <div className={cn('font-bold uppercase tracking-wide text-[11px]', g.cls)}>{g.label}</div>
              <div className="flex flex-wrap gap-1">
                {g.list.length ? g.list.map((x) => <TypeBadge key={x.type.id} type={x.type} size="xs" />) : <span className="text-[var(--text-muted)]">None</span>}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="surface rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-emerald-500" />
          <h2 className="text-base font-bold">Where to Find ({encounters.length + eggPools.length})</h2>
        </div>

        {eggPools.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-pink-500">
              <Egg className="w-3.5 h-3.5" /> Wonder Eggs:
            </span>
            {eggPools.map((pool) => (
              <Link
                key={pool}
                to={`/eggs?pool=${encodeURIComponent(pool)}`}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-pink-500/10 text-pink-600 dark:text-pink-300 border border-pink-500/30 hover:bg-pink-500/20 transition"
              >
                {pool}
              </Link>
            ))}
          </div>
        )}

        {encounters.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            {eggPools.length
              ? 'Available via the Wonder Egg pool(s) above (or by evolving a pre-evolution).'
              : 'No direct wild encounter listed. Try checking a pre-evolution, evolution, or Mega Stone.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                  <th className="py-2 pr-4">Location</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Time</th>
                  <th className="py-2 pr-4">Rate</th>
                  <th className="py-2 pr-4">Level</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {encounters.map((enc, idx) => (
                  <tr key={idx} className="hover:bg-[var(--bg-surface-2)]/60">
                    <td className="py-2 pr-4 font-semibold">
                      <Link to={`/locations/${slugRoute(enc.location)}`} className="text-[var(--accent)] hover:underline">
                        {enc.location}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{enc.method}{enc.stars ? ` ${enc.stars}` : ''}</td>
                    <td className="py-2 pr-4 text-[var(--text-secondary)]">{enc.time || 'All'}</td>
                    <td className="py-2 pr-4 font-mono-num">{enc.rarity || '—'}</td>
                    <td className="py-2 pr-4 font-mono-num">{enc.level || '—'}</td>
                    <td className="py-2 text-[var(--text-secondary)]">
                      {enc.code ? (
                        <span>Code: <code className="font-mono-num font-bold text-[var(--accent)]">{enc.code}</code> {enc.notes ? `· ${enc.notes}` : ''}</span>
                      ) : (
                        enc.notes || '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold">Learnset</h2>
          <div className="flex flex-wrap gap-1.5">
            {([
              ['level', `Level-Up (${sp.levelupMoves.length})`],
              ['tm', `TMs/HMs (${sp.tmMoves.length})`],
              ['tutor', `Tutors (${sp.tutorMoves.length})`],
              ['egg', `Egg (${sp.eggMoves.length})`],
            ] as [LearnTab, string][]).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setLearnTab(k)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
                  learnTab === k
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                )}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                <th className="py-2 pr-3 w-20">Source</th>
                <th className="py-2 pr-3">Move</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Cat</th>
                <th className="py-2 pr-3">Pow</th>
                <th className="py-2 pr-3">Acc</th>
                <th className="py-2">Notes / Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {moveRows.map(({ move, extra }, idx) => {
                const noteText =
                  learnTab === 'tm' && move.tmLocation
                    ? move.tmLocation
                    : learnTab === 'tutor' && move.tutorLocations?.length
                      ? move.tutorLocations.map((tl) => `${tl.location} (${tl.npc}${tl.cost ? `, ${tl.cost}` : ''})`).join('; ')
                      : move.description;
                return (
                  <tr key={`${move.id}-${extra}-${idx}`} className="hover:bg-[var(--bg-surface-2)]/60">
                    <td className="py-2 pr-3 font-mono-num font-semibold text-[var(--text-secondary)]">{extra}</td>
                    <td className="py-2 pr-3 font-semibold whitespace-nowrap">
                      <Link to={`/moves/${move.id}`} className="hover:text-[var(--accent)] hover:underline">
                        {move.name}
                      </Link>
                      {(mode === 'restricted' || mode === 'hardcore') && move.restrictedBanned && (
                        <span className="ml-2"><RestrictedBadge text={move.restrictedBanned} /></span>
                      )}
                    </td>
                    <td className="py-2 pr-3"><TypeBadge type={data.typesById[move.type]} size="xs" /></td>
                    <td className="py-2 pr-3"><SplitBadge split={move.split} /></td>
                    <td className="py-2 pr-3 font-mono-num">{formatMovePower(move.power)}</td>
                    <td className="py-2 pr-3 font-mono-num">{move.accuracy ? `${move.accuracy}%` : '—'}</td>
                    <td className="py-2 text-[var(--text-secondary)] max-w-sm" title={noteText}>
                      {noteText}
                    </td>
                  </tr>
                );
              })}
              {moveRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[var(--text-muted)]">No moves in this category.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords className="w-4 h-4 text-amber-500" />
            <h2 className="text-base font-bold">
              Boss Appearances ({bossApps.length} in {activeBossMode === 'hardcore' ? 'Hardcore' : 'Default'})
            </h2>
          </div>
          {otherModeBossCount > 0 && (
            <span className="text-xs text-[var(--text-muted)]">
              +{otherModeBossCount} in {activeBossMode === 'hardcore' ? 'Default' : 'Hardcore'} mode
            </span>
          )}
        </div>

        {bossApps.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">Not used by any major boss in this difficulty mode.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bossApps.map(({ boss, mon }, i) => {
              const hidden = hideSpoilers && boss.spoiler && !revealedSpoilers.has(boss.id);
              return (
                <SpoilerGate
                  key={`${boss.id}-${i}`}
                  id={boss.id}
                  compact
                  hidden={hidden}
                  label={`${boss.category} Spoiler`}
                  onReveal={() => revealSpoiler(boss.id)}
                >
                  <Link
                    to={`/bosses/${boss.id}`}
                    className="block p-3.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[var(--text-primary)]">{boss.displayName}</span>
                      <span className="font-mono-num text-xs text-[var(--text-muted)]">Lv. {mon.level}</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {boss.category}{boss.subtitle ? ` · ${boss.subtitle}` : ''} · {mon.nature} · {mon.ability}{mon.item ? ` @ ${mon.item}` : ''}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">{mon.moves.join(' / ')}</div>
                  </Link>
                </SpoilerGate>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
