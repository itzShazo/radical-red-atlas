import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  Egg,
  EyeOff,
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
import { cn, formatDexNum, matchesDexQuery, normalizeText, slugRoute } from '../lib/utils';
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
  rank: number;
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

function scoreMatch(text: string, q: string): number {
  const n = normalizeText(text);
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.includes(` ${q}`)) return 2;
  if (n.includes(q)) return 3;
  return 99;
}

export const CommandPalette: React.FC = () => {
  const { data, searchOpen, setSearchOpen, mode, hideSpoilers, revealedSpoilers } = useAtlas();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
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
      const megaX = data.species.find((s) => s.key === 'Charizard-Mega-X');
      return [
        {
          id: 'q-dex',
          category: 'pokemon',
          title: 'Charizard (Mega X)',
          subtitle: 'Pokédex #006 · Fire / Dragon',
          to: `/pokedex/${megaX?.id ?? 870}`,
          spriteId: megaX?.spriteId ?? 870,
          badge: 'Mega',
          rank: 0,
        },
        { id: 'q-boss', category: 'bosses', title: 'Gym Leader Brock', subtitle: 'Pewter City · First Gym Cap', to: '/bosses', badge: 'Quick', rank: 0 },
        { id: 'q-loc', category: 'locations', title: 'Route 1', subtitle: 'Grass / Cave Day & Night encounters', to: `/locations/${slugRoute('Route 1')}`, badge: 'Quick', rank: 0 },
        { id: 'q-tm', category: 'items', title: 'TMs, Move Tutors & Mega Stones', subtitle: `${data.itemsGuide.tms.length} TMs · ${data.itemsGuide.tutors.length} Tutors · ${data.itemsGuide.megaStones.length} Mega Stones`, to: '/items', badge: 'Quick', rank: 0 },
        { id: 'q-egg', category: 'items', title: 'Wonder Egg Pools', subtitle: 'Pewter, Cerulean/Vermilion, Paldea & Sevii', to: '/eggs', badge: 'Quick', rank: 0 },
        { id: 'q-code', category: 'codes', title: 'Woyaopp', subtitle: 'NES Code · Infinite Rare Candies + Pomeg Berries', to: '/guides?tab=codes', badge: 'Code', rank: 0 },
      ];
    }

    const out: SearchResult[] = [];
    const targetMode = mode === 'hardcore' ? 'hardcore' : 'default';

    if (cat === 'all' || cat === 'pokemon') {
      const bucket: SearchResult[] = [];
      for (const s of data.species) {
        const dexHit = matchesDexQuery(s.dexId, query);
        const r = dexHit ? 0 : Math.min(scoreMatch(s.displayName, q), scoreMatch(s.key, q));
        if (r < 99) {
          const tnames = s.types.map((t) => data.typesById[t]?.name).filter(Boolean).join(' / ');
          bucket.push({
            id: `p-${s.id}`,
            category: 'pokemon',
            title: s.displayName,
            subtitle: `${formatDexNum(s.dexId)} · ${tnames} · BST ${s.bst}`,
            to: `/pokedex/${s.id}`,
            spriteId: s.spriteId,
            badge: s.isSevii ? 'Sevii' : s.isMega ? 'Mega' : undefined,
            rank: r,
          });
        }
      }
      bucket.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
      out.push(...bucket.slice(0, cat === 'all' ? 8 : 30));
    }

    if (cat === 'all' || cat === 'bosses') {
      const bucket: SearchResult[] = [];
      for (const b of data.bosses) {
        if (b.mode !== targetMode) continue;
        const hidden = hideSpoilers && b.spoiler && !revealedSpoilers.has(b.id);
        if (hidden) {
          // Only match category if spoiler-hidden so names don't leak
          if (scoreMatch(b.category, q) < 99) {
            bucket.push({
              id: `b-${b.id}`,
              category: 'bosses',
              title: `${b.category} (Spoiler Boss)`,
              subtitle: `${b.mode === 'hardcore' ? 'Hardcore' : 'Default'} · Open to reveal`,
              to: `/bosses/${b.id}`,
              badge: 'Spoiler',
              rank: 3,
            });
          }
          continue;
        }
        const r = Math.min(scoreMatch(b.displayName, q), scoreMatch(b.category, q), b.subtitle ? scoreMatch(b.subtitle, q) : 99);
        if (r < 99) {
          bucket.push({
            id: `b-${b.id}`,
            category: 'bosses',
            title: b.displayName,
            subtitle: `${b.mode === 'hardcore' ? 'Hardcore' : 'Default'} · ${b.category}${b.subtitle ? ` · ${b.subtitle}` : ''}`,
            to: `/bosses/${b.id}`,
            badge: `${b.team.length} mons`,
            rank: r,
          });
        }
      }
      bucket.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
      out.push(...bucket.slice(0, cat === 'all' ? 6 : 25));
    }

    if (cat === 'all' || cat === 'locations') {
      const bucket: SearchResult[] = [];
      for (const loc of refs.locationsList) {
        const r = scoreMatch(loc.name, q);
        if (r < 99) {
          bucket.push({
            id: `l-${loc.name}`,
            category: 'locations',
            title: loc.name,
            subtitle: `${loc.encounters.length} encounters · ${loc.methods.slice(0, 3).join(', ')}`,
            to: `/locations/${slugRoute(loc.name)}`,
            rank: r,
          });
        }
      }
      bucket.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
      out.push(...bucket.slice(0, cat === 'all' ? 6 : 25));
    }

    if (cat === 'all' || cat === 'moves') {
      const bucket: SearchResult[] = [];
      for (const m of data.moves) {
        const r = Math.min(
          scoreMatch(m.name, q),
          m.tm ? scoreMatch(m.tm, q) : 99,
          normalizeText(m.description).includes(q) ? 4 : 99,
        );
        if (r < 99) {
          const tn = data.typesById[m.type]?.name || '';
          const pow = m.power <= 0 ? '—' : m.power === 1 ? 'Var' : String(m.power);
          bucket.push({
            id: `m-${m.id}`,
            category: 'moves',
            title: m.name,
            subtitle: `${tn} · Pow ${pow} · Acc ${m.accuracy || '—'}${m.tm ? ` · ${m.tm}` : ''}`,
            to: `/moves/${m.id}`,
            badge: m.tm || undefined,
            rank: r,
          });
        }
      }
      bucket.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
      out.push(...bucket.slice(0, cat === 'all' ? 6 : 25));
    }

    if (cat === 'all' || cat === 'abilities') {
      const bucket: SearchResult[] = [];
      for (const a of data.abilities) {
        const aliasRank = a.aliases?.length ? Math.min(...a.aliases.map((al) => scoreMatch(al, q))) : 99;
        const r = Math.min(scoreMatch(a.name, q), aliasRank, normalizeText(a.description).includes(q) ? 4 : 99);
        if (r < 99) {
          bucket.push({
            id: `a-${a.id}`,
            category: 'abilities',
            title: a.name,
            subtitle: a.description.slice(0, 75),
            to: `/abilities/${a.id}`,
            badge: a.restrictedStatus === 'banned' ? 'Banned' : a.restrictedStatus === 'changed' ? 'Changed' : undefined,
            rank: r,
          });
        }
      }
      bucket.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title));
      out.push(...bucket.slice(0, cat === 'all' ? 5 : 25));
    }

    if (cat === 'all' || cat === 'items') {
      const tmHits: SearchResult[] = [];
      for (const tm of data.itemsGuide.tms) {
        const r = Math.min(scoreMatch(tm.tm, q), scoreMatch(tm.move, q), normalizeText(tm.location).includes(q) ? 4 : 99);
        if (r < 99) {
          tmHits.push({
            id: `tm-${tm.tm}`,
            category: 'items',
            title: `${tm.tm} — ${tm.move}`,
            subtitle: tm.location,
            to: `/items?tab=tms&q=${encodeURIComponent(tm.tm)}`,
            rank: r,
          });
        }
      }
      const megaHits: SearchResult[] = [];
      for (const ms of data.itemsGuide.megaStones) {
        const r = Math.min(scoreMatch(ms.item, q), normalizeText(ms.location).includes(q) ? 4 : 99);
        if (r < 99) {
          megaHits.push({
            id: `ms-${ms.item}`,
            category: 'items',
            title: ms.item,
            subtitle: ms.location.replace(/\n/g, ' ').slice(0, 80),
            to: `/items?tab=mega&q=${encodeURIComponent(ms.item)}`,
            badge: 'Mega',
            rank: r,
          });
        }
      }
      const zHits: SearchResult[] = [];
      for (const z of data.itemsGuide.zCrystals) {
        const r = Math.min(scoreMatch(z.item, q), normalizeText(z.location).includes(q) ? 4 : 99);
        if (r < 99) {
          zHits.push({
            id: `z-${z.item}`,
            category: 'items',
            title: z.item,
            subtitle: z.location,
            to: `/items?tab=z&q=${encodeURIComponent(z.item)}`,
            badge: 'Z-Crystal',
            rank: r,
          });
        }
      }
      const ovHits: SearchResult[] = [];
      for (let i = 0; i < data.itemsGuide.overworld.length; i++) {
        const it = data.itemsGuide.overworld[i];
        const r = Math.min(scoreMatch(it.item, q), normalizeText(it.location).includes(q) ? 4 : 99);
        if (r < 99) {
          ovHits.push({
            id: `ov-${it.item}-${i}`,
            category: 'items',
            title: it.item + (it.qty ? ` [${it.qty}]` : ''),
            subtitle: it.location.slice(0, 80),
            to: `/items?tab=overworld&q=${encodeURIComponent(it.item)}`,
            rank: r,
          });
        }
      }
      const tutHits: SearchResult[] = [];
      for (let i = 0; i < data.itemsGuide.tutors.length; i++) {
        const tut = data.itemsGuide.tutors[i];
        const hitMove = tut.moves.find((m) => normalizeText(m.name).includes(q));
        if (hitMove || normalizeText(tut.location).includes(q) || normalizeText(tut.npc).includes(q)) {
          tutHits.push({
            id: `tut-${i}`,
            category: 'items',
            title: `Tutor: ${tut.npc} (${tut.location.slice(0, 32)})`,
            subtitle: tut.moves.map((m) => m.name).join(', ').slice(0, 80),
            to: `/items?tab=tutors&q=${encodeURIComponent(hitMove ? hitMove.name : tut.location)}`,
            badge: 'Tutor',
            rank: hitMove ? 2 : 4,
          });
        }
      }
      const perBucket = cat === 'all' ? 4 : 15;
      out.push(...tmHits.slice(0, perBucket), ...megaHits.slice(0, perBucket), ...zHits.slice(0, perBucket), ...tutHits.slice(0, perBucket), ...ovHits.slice(0, perBucket));
    }

    if (cat === 'all' || cat === 'codes') {
      const codeHits: SearchResult[] = [];
      for (const sc of data.guides.secretCodes) {
        const r = Math.min(scoreMatch(sc.code, q), normalizeText(sc.description).includes(q) ? 4 : 99);
        if (r < 99) {
          codeHits.push({
            id: `c-${sc.code}`,
            category: 'codes',
            title: sc.code,
            subtitle: `${sc.place} · ${sc.description.slice(0, 68)}`,
            to: '/guides?tab=codes',
            badge: sc.category,
            rank: r,
          });
        }
      }
      out.push(...codeHits.slice(0, cat === 'all' ? 5 : 30));
    }

    return cat === 'all' ? out.sort((a, b) => a.rank - b.rank) : out;
  }, [data, refs, query, cat, mode, hideSpoilers, revealedSpoilers]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, cat]);

  useEffect(() => {
    const active = listRef.current?.querySelector(`[data-idx="${activeIdx}"]`);
    if (active) active.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  if (!searchOpen) return null;

  const go = (r: SearchResult) => {
    setSearchOpen(false);
    navigate(r.to);
  };

  const iconFor = (r: SearchResult) => {
    if (r.badge === 'Spoiler') return <EyeOff className="w-4 h-4 text-amber-500" />;
    switch (r.category) {
      case 'pokemon': return <Sparkles className="w-4 h-4 text-[var(--accent)]" />;
      case 'bosses': return <Swords className="w-4 h-4 text-amber-500" />;
      case 'locations': return <MapPin className="w-4 h-4 text-emerald-500" />;
      case 'moves': return <Zap className="w-4 h-4 text-sky-500" />;
      case 'abilities': return <Compass className="w-4 h-4 text-teal-500" />;
      case 'items': return <BookOpen className="w-4 h-4 text-orange-500" />;
      case 'codes': return <KeyRound className="w-4 h-4 text-rose-500" />;
      default: return <Egg className="w-4 h-4" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm pt-16 sm:pt-24 px-4"
      onClick={() => setSearchOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Global Atlas search"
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
                setActiveIdx((i) => Math.min(Math.max(0, results.length - 1), i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && results[activeIdx]) {
                go(results[activeIdx]);
              } else if (e.key === 'Escape') {
                setSearchOpen(false);
              }
            }}
            placeholder="Search Pokémon (#006), bosses, routes, moves, abilities, TMs, items, codes..."
            aria-label="Search Radical Red Atlas"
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

        <div ref={listRef} role="listbox" className="max-h-[58vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">
              No matches for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((r, i) => (
              <button
                key={r.id}
                data-idx={i}
                role="option"
                aria-selected={i === activeIdx}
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
                    {iconFor(r)}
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
