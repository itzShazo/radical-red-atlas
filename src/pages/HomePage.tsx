import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Backpack,
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Egg,
  MapPin,
  Search,
  Sparkles,
  Swords,
  Zap,
  ShieldAlert,
} from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { getCrossRefs } from '../lib/data';
import { getLevelCapForMode, getModeLabel } from '../lib/utils';
import { ModePill, PokemonSprite } from '../components/ui';

export const HomePage: React.FC = () => {
  const { data, mode, setSearchOpen, tracker } = useAtlas();

  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  if (!data || !refs) return null;

  const nextCap = data.guides.levelCaps.find((c) => !tracker.capsCleared.includes(c.id)) ?? data.guides.levelCaps[data.guides.levelCaps.length - 1];
  const allCapsCleared = tracker.capsCleared.length >= data.guides.levelCaps.length;
  const currentCapNum = nextCap ? getLevelCapForMode(nextCap, mode) : 100;
  const nesCodes = data.guides.secretCodes.filter((c) => c.place.startsWith('NES'));

  const featuredIds = [
    data.species.find((s) => s.key === 'Charizard-Mega-X')?.id,
    data.species.find((s) => s.key === 'Dodrio-Sevii')?.id,
    data.species.find((s) => s.key === 'Centiskorch-Sevii')?.id,
    data.species.find((s) => s.key === 'Noivern-Sevii')?.id,
  ].filter((x): x is number => x != null);

  const sectionCards = [
    {
      to: '/pokedex',
      title: 'Pokédex',
      icon: Sparkles,
      stat: `${data.species.length} entries`,
      desc: 'v4.1 stats, types, abilities, learnsets, evolutions, Seviian & Mega forms.',
      accent: 'text-[var(--accent)]',
    },
    {
      to: '/bosses',
      title: 'Boss Guide',
      icon: Swords,
      stat: `${data.bosses.filter((b) => b.mode === (mode === 'hardcore' ? 'hardcore' : 'default')).length} battles`,
      desc: 'Full Default & Hardcore teams, EVs, speeds, Showdown export & spoiler shield.',
      accent: 'text-amber-500',
    },
    {
      to: '/calc',
      title: 'Battle & AI Calc',
      icon: Calculator,
      stat: 'v4.1 AI',
      desc: 'Import your Poképaste or Run Tracker team, check OHKOs, and predict RR 4.1 AI moves & switch-ins.',
      accent: 'text-[var(--accent)]',
    },
    {
      to: '/locations',
      title: 'Locations & Raids',
      icon: MapPin,
      stat: `${refs.locationsList.length} areas`,
      desc: 'Day/Night grass, fishing, surfing, Safari Zone, Raid Dens & drop tables.',
      accent: 'text-emerald-500',
    },
    {
      to: '/items',
      title: 'Items, TMs & Tutors',
      icon: Backpack,
      stat: `${data.itemsGuide.tms.length} TMs · ${data.itemsGuide.megaStones.length} Megas`,
      desc: 'Every TM/HM, Move Tutor, Mega Stone, Z-Crystal, Shop & Care Package.',
      accent: 'text-orange-500',
    },
    {
      to: '/moves',
      title: 'Moves',
      icon: Zap,
      stat: `${data.moves.length} moves`,
      desc: 'Power, accuracy, PP, TM/tutor locations, learners & HC/Restricted bans.',
      accent: 'text-sky-500',
    },
    {
      to: '/abilities',
      title: 'Abilities',
      icon: BookOpen,
      stat: `${data.abilities.length} abilities`,
      desc: 'Descriptions, equivalent aliases, Pokémon holders, boss users & HC changes.',
      accent: 'text-cyan-500',
    },
    {
      to: '/eggs',
      title: 'Wonder Eggs',
      icon: Egg,
      stat: `${data.wonderEggs.pools.length} pools`,
      desc: 'Pewter, Cerulean/Vermilion, Paldean & Seviian egg pools with type filtering.',
      accent: 'text-pink-500',
    },
    {
      to: '/guides',
      title: 'Guides & Codes',
      icon: BookOpen,
      stat: 'v4.1 Docs',
      desc: 'Level caps, Hardcore bans, evolution changes, followers, codes & changelogs.',
      accent: 'text-teal-500',
    },
    {
      to: '/tracker',
      title: 'Run Tracker',
      icon: ClipboardCheck,
      stat: `${tracker.capsCleared.length}/${data.guides.levelCaps.length} caps`,
      desc: 'Local Nuzlocke tracker: badges, encounters, bosses beaten & TM checklist.',
      accent: 'text-rose-500',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="surface hero-pokeball rounded-2xl p-6 sm:p-8">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono-num font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
                Pokémon Radical Red v4.1
              </span>
              <ModePill mode={mode} />
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
              Radical Red <span className="text-[var(--accent)]">Atlas</span>
            </h1>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              A fast, searchable, cross-referenced wiki built from the official Radical Red v4.1 documentation and
              Pokédex data — complete with mode-aware level caps, boss rosters, encounter tables, and a built-in
              run tracker.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold transition cursor-pointer shadow-sm"
              >
                <Search className="w-4 h-4" />
                Search Everything
                <kbd className="ml-1 px-1.5 py-0.5 rounded bg-black/20 font-mono-num text-[10px]">Ctrl+K</kbd>
              </button>
              <Link
                to="/bosses"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)] transition"
              >
                Browse Bosses
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Current Level Cap & Featured Sprites */}
          <div className="flex flex-col gap-3 shrink-0 lg:w-72">
            <div className="surface-2 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {allCapsCleared ? 'All Caps Cleared' : `Next Level Cap (${getModeLabel(mode)})`}
                </span>
                <span className="font-mono-num text-xl font-extrabold text-[var(--accent)]">
                  Lv. {currentCapNum}
                </span>
              </div>
              <div className="text-xs font-medium text-[var(--text-primary)]">{nextCap?.milestone}</div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[var(--text-muted)]">
                  {tracker.capsCleared.length} / {data.guides.levelCaps.length} cleared
                </span>
                <Link to="/tracker" className="text-[11px] font-semibold text-[var(--accent)] hover:underline">
                  Open Tracker →
                </Link>
              </div>
            </div>

            <div className="flex items-center justify-between px-2">
              {featuredIds.map((id) => {
                const sp = data.speciesById[id];
                if (!sp) return null;
                return (
                  <Link
                    key={id}
                    to={`/pokedex/${id}`}
                    title={sp.displayName}
                    className="p-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition hover:-translate-y-0.5"
                  >
                    <PokemonSprite species={sp} alt={sp.displayName} size={46} />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Mode Callout for Restricted / Hardcore */}
      {(mode === 'hardcore' || mode === 'restricted') && (
        <div
          className={`rounded-xl p-4 flex items-start gap-3 border ${
            mode === 'hardcore'
              ? 'bg-red-500/10 border-red-500/30'
              : 'bg-amber-500/10 border-amber-500/35'
          }`}
        >
          <ShieldAlert className={`w-5 h-5 shrink-0 mt-0.5 ${mode === 'hardcore' ? 'text-red-500' : 'text-amber-600 dark:text-amber-400'}`} />
          <div className="text-xs sm:text-sm text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)] capitalize">{mode} Mode Active:</strong>{' '}
            {mode === 'hardcore'
              ? 'Boss rosters switched to Hardcore Mode with permanent AI weather/terrain, adjusted first 4 level caps, swapped Mega Stones (Charizardite X/Y & Gardevoirite/Cameruptite), and banned setup moves/abilities highlighted site-wide.'
              : 'Restricted bans on setup moves, weather/terrain moves, hazards, and select abilities are highlighted site-wide (boss teams remain Default Mode).'}
            {' '}
            <Link to="/guides?tab=restrictions" className="text-[var(--accent)] font-semibold hover:underline">
              View all rules →
            </Link>
          </div>
        </div>
      )}

      {/* Section Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {sectionCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.to}
              to={card.to}
              className="surface rounded-xl p-5 flex flex-col gap-3 hover:border-[var(--border-strong)] hover:-translate-y-0.5 transition group"
            >
              <div className="flex items-center justify-between">
                <div className={`w-9 h-9 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-center ${card.accent}`}>
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <span className="font-mono-num text-[11px] font-semibold text-[var(--text-muted)]">{card.stat}</span>
              </div>
              <div>
                <h2 className="font-bold text-base text-[var(--text-primary)] group-hover:text-[var(--accent)] transition flex items-center gap-1">
                  {card.title}
                  <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition" />
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">{card.desc}</p>
              </div>
            </Link>
          );
        })}
      </section>

      {/* Quick NES Secret Codes Strip */}
      <section className="surface rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">Pallet Town NES Secret Codes</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Enter case-sensitive codes at the game console in the player&rsquo;s bedroom.
            </p>
          </div>
          <Link to="/guides?tab=codes" className="text-xs font-semibold text-[var(--accent)] hover:underline shrink-0">
            All Codes &amp; NG+ →
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {nesCodes.map((c) => (
            <div key={c.code} className="surface-2 rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <code className="font-mono-num text-sm font-bold text-[var(--accent)]">{c.code}</code>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500/60" />
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{c.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
