import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  Egg,
  KeyRound,
  MapPin,
  Search,
  Sparkles,
  Swords,
  Zap,
  X,
} from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { getCrossRefs } from '../lib/data';
import { cn, formatDexNum, normalizeText, slugRoute } from '../lib/utils';
import { PokemonSprite } from './ui';

type ResultCategory = 'all' | 'pokemon' | 'bosses' | 'locations' | 'moves' | 'abilities' | 'items' | 'codes';

interface SearchResult {
  id: string;
  category: Exclude<ResultCategory, 'all'>;
  title: string;
  subtitle: string;
  to: string;
  spriteId?: number | null;
  badge?: string;
}

const CAT_LABELS: { id: ResultCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pokemon', label: 'Pokémon' },
  { id: 'bosses', label: 'Bosses' },
  { id: 'locations', label: 'Locations' },
  { id: 'moves', label: 'Moves' },
  { id: 'abilities', label: 'Abilities' },
  { id: 'items', label: 'Items/TMs' },
  { id: 'codes', label: 'Codes' },
];

export const CommandPalette: React.FC = () => {
  const { data, searchOpen, setSearchOpen, mode } = useAtlas();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<ResultCategory>('all');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (searchOpen) {
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    } else {
      setQuery('');
      setCat('all');
    }
  }, [searchOpen]);

  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  const results = useMemo<SearchResult[]>(() => {
    if (!data || !refs) return [];
    const q = normalizeText(query);
    if (!q) {
      return [
        { id: 'q-dex', category: 'pokemon', title: 'Charizard (Mega X)', subtitle: 'Pokédex #006 · Fire / Dragon', to: '/pokedex/6', badge: 'Quick' },
        { id: 'q-boss', category: 'bosses', title: 'Gym Leader Brock', subtitle: 'Pewter City · First Gym Cap', to: '/bosses', badge: 'Quick' },
        { id: 'q-loc', category: 'locations', title: 'Route 1', subtitle: 'Grass / Cave Day & Night encounters', to: `/locations/${slugRoute('Route 1')}`, badge: 'Quick' },
        { id: 'q-tm', category: 'items', title: 'TMs, Move Tutors & Mega Stones', subtitle: '120 TMs · 16 Tutors · 62 Mega Stones', to: '/items', badge: 'Quick' },
        { id: 'q-egg', category: 'items', title: 'Wonder Egg Pools', subtitle: 'Pewter, Cerulean/Vermilion, Paldea & Sevii', to: '/eggs', badge: 'Quick' },
        { id: 'q-code', category: 'codes', title: 'Woyaopp', subtitle: 'NES Code · Infinite Rare Candies + Pomeg Berries', to: '/guides?tab=codes', badge: 'Code' },
      ];
    }

    const out: SearchResult[] = [];
    const push = (r: SearchResult) => out.push(r);

    if (cat === 'all' || cat === 'pokemon') {
      let c = 0;
      for (const s of data.species) {
        if (
          normalizeText(s.displayName).includes(q) ||
          normalizeText(s.key).includes(q) ||
          String(s.dexId) === q
        ) {
          const tnames = s.types.map((t) => data.typesById[t]?.name).filter(Boolean).join(' / ');
          push({
            id: `p-${s.id}`,
            category: 'pokemon',
            title: s.displayName,
            subtitle: `${formatDexNum(s.dexId)} · ${tnames} · BST ${s.bst}`,
            to: `/pokedex/${s.id}`,
            spriteId: s.spriteId,
            badge: s.isSevii ? 'Sevii' : s.isMega ? 'Mega' : undefined,
          });
          if (++c >= (cat === 'all' ? 8 : 30)) break;
        }
      }
    }

    if (cat === 'all' || cat === 'bosses') {
      const targetMode = mode === 'hardcore' ? 'hardcore' : 'default';
      let c = 0;
      for (const b of data.bosses) {
        if (b.mode !== targetMode && cat === 'all') continue;
        if (
          normalizeText(b.displayName).includes(q) ||
          normalizeText(b.category).includes(q) ||
          (b.subtitle && normalizeText(b.subtitle).includes(q))
        ) {
          push({
            id: `b-${b.id}`,
            category: 'bosses',
            title: b.displayName,
            subtitle: `${b.mode === 'hardcore' ? 'Hardcore' : 'Default'} · ${b.category}${b.subtitle ? ` · ${b.subtitle}` : ''}`,
            to: `/bosses/${b.id}`,
            badge: `${b.team.length} mons`,
          });
          if (++c >= (cat === 'all' ? 6 : 25)) break;
        }
      }
    }

    if (cat === 'all' || cat === 'locations') {
      let c = 0;
      for (const loc of refs.locationsList) {
        if (normalizeText(loc.name).includes(q)) {
          push({
            id: `l-${loc.name}`,
            category: 'locations',
            title: loc.name,
            subtitle: `${loc.encounters.length} encounters · ${loc.methods.slice(0, 3).join(', ')}`,
            to: `/locations/${slugRoute(loc.name)}`,
          });
          if (++c >= (cat === 'all' ? 6 : 25)) break;
        }
      }
    }

    if (cat === 'all' || cat === 'moves') {
      let c = 0;
      for (const m of data.moves) {
        if (normalizeText(m.name).includes(q) || (m.tm && normalizeText(m.tm).includes(q))) {
          const tn = data.typesById[m.type]?.name || '';
          push({
            id: `m-${m.id}`,
            category: 'moves',
            title: m.name,
            subtitle: `${tn} · Pow ${m.power || '—'} · Acc ${m.accuracy || '—'}${m.tm ? ` · ${m.tm}` : ''}`,
            to: `/moves/${m.id}`,
            badge: m.tm || undefined,
          });
          if (++c >= (cat === 'all' ? 6 : 25)) break;
        }
      }
    }

    if (cat === 'all' || cat === 'abilities') {
      let c = 0;
      for (const a of data.abilities) {
        if (normalizeText(a.name).includes(q) || normalizeText(a.description).includes(q)) {
          push({
            id: `a-${a.id}`,
            category: 'abilities',
            title: a.name,
            subtitle: a.description.slice(0, 75),
            to: `/abilities/${a.id}`,
            badge: a.restrictedStatus === 'banned' ? 'Banned' : a.restrictedStatus === 'changed' ? 'Changed' : undefined,
          });
          if (++c >= (cat === 'all' ? 5 : 25)) break;
        }
      }
    }

    if (cat === 'all' || cat === 'items') {
      let c = 0;
      for (const tm of data.itemsGuide.tms) {
        if (normalizeText(tm.tm).includes(q) || normalizeText(tm.move).includes(q) || normalizeText(tm.location).includes(q)) {
          push({
            id: `tm-${tm.tm}`,
            category: 'items',
            title: `${tm.tm} — ${tm.move}`,
            subtitle: tm.location,
            to: `/items?tab=tms&q=${encodeURIComponent(tm.tm)}`,
          });
          if (++c >= 6) break;
        }
      }
      for (const ms of data.itemsGuide.megaStones) {
        if (normalizeText(ms.item).includes(q) || normalizeText(ms.location).includes(q)) {
          push({
            id: `ms-${ms.item}`,
            category: 'items',
            title: ms.item,
            subtitle: ms.location.replace(/\n/g, ' ').slice(0, 80),
            to: `/items?tab=mega&q=${encodeURIComponent(ms.item)}`,
            badge: 'Mega',
          });
          if (++c >= (cat === 'all' ? 8 : 25)) break;
        }
      }
      for (const it of data.itemsGuide.overworld) {
        if (c >= (cat === 'all' ? 10 : 30)) break;
        if (normalizeText(it.item).includes(q)) {
          push({
            id: `ov-${it.item}-${c}`,
            category: 'items',
            title: it.item + (it.qty ? ` [${it.qty}]` : ''),
            subtitle: it.location.slice(0, 80),
            to: `/items?tab=overworld&q=${encodeURIComponent(it.item)}`,
          });
          c++;
        }
      }
    }

    if (cat === 'all' || cat === 'codes') {
      for (const sc of data.guides.secretCodes) {
        if (normalizeText(sc.code).includes(q) || normalizeText(sc.description).includes(q)) {
          push({
            id: `c-${sc.code}`,
            category: 'codes',
            title: sc.code,
            subtitle: `${sc.place} · ${sc.description.slice(0, 68)}`,
            to: '/guides?tab=codes',
            badge: sc.category,
          });
        }
      }
    }

    return out;
  }, [data, refs, query, cat, mode]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, cat]);

  if (!searchOpen) return null;

  const go = (r: SearchResult) => {
    setSearchOpen(false);
    navigate(r.to);
  };

  const iconFor = (c: SearchResult['category']) => {
    switch (c) {
      case 'pokemon':
        return <Sparkles className="w-4 h-4 text-[var(--accent)]" />;
      case 'bosses':
        return <Swords className="w-4 h-4 text-amber-500" />;
      case 'locations':
        return <MapPin className="w-4 h-4 text-emerald-500" />;
      case 'moves':
        return <Zap className="w-4 h-4 text-sky-500" />;
      case 'abilities':
        return <Compass className="w-4 h-4 text-teal-500" />;
      case 'items':
        return <BookOpen className="w-4 h-4 text-orange-500" />;
      case 'codes':
        return <KeyRound className="w-4 h-4 text-rose-500" />;
      default:
        return <Egg className="w-4 h-4" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm pt-16 sm:pt-24 px-4"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-2xl surface overflow-hidden shadow-2xl border border-[var(--border-strong)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-5 h-5 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && results[activeIdx]) {
                go(results[activeIdx]);
              } else if (e.key === 'Escape') {
                setSearchOpen(false);
              }
            }}
            placeholder="Search Pokémon, bosses, routes, moves, abilities, TMs, items, secret codes..."
            className="flex-1 bg-transparent outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="p-1 rounded-lg hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-4 py-2 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/60">
          {CAT_LABELS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition cursor-pointer',
                cat === c.id
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              No matches for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((r, i) => (
              <button
                key={r.id}
                type="button"
                onClick={() => go(r)}
                onMouseEnter={() => setActiveIdx(i)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition cursor-pointer',
                  i === activeIdx ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-surface-2)]',
                )}
              >
                {r.spriteId != null ? (
                  <PokemonSprite spriteId={r.spriteId} alt={r.title} size={36} />
                ) : (
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] shrink-0">
                    {iconFor(r.category)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[var(--text-primary)] truncate">{r.title}</span>
                    {r.badge && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shrink-0">
                        {r.badge}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate">{r.subtitle}</div>
                </div>
                <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] shrink-0">
                  {r.category}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2 text-[11px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/40">
          <span>↑↓ navigate · Enter open · Esc close</span>
          <span>Shortcut: Ctrl+K or /</span>
        </div>
      </div>
    </div>
  );
};
