import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Search } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { getCrossRefs } from '../lib/data';
import { cn, normalizeText } from '../lib/utils';
import { ItemSprite, SplitBadge, TypeBadge } from '../components/ui';

type ItemTab = 'tms' | 'tutors' | 'overworld' | 'mega' | 'z' | 'shops' | 'care' | 'useful';
const VALID_TABS = new Set<ItemTab>(['tms', 'tutors', 'overworld', 'mega', 'z', 'shops', 'care', 'useful']);

const HC_UNOBTAINABLE_ITEMS = new Set([
  'weakness policy',
  'throat spray',
  'air balloon',
  'light clay',
  'heat rock',
  'damp rock',
  'icy rock',
  'smooth rock',
  'booster energy',
  'eject button',
]);

const PAGE_SIZE = 100;

export const ItemsPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab') as ItemTab | null;
  const tab: ItemTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'tms';
  const query = params.get('q') || '';
  const [overworldLimit, setOverworldLimit] = useState(PAGE_SIZE);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);
  const { data, mode, tracker, toggleTmCollected, toggleMegaCollected } = useAtlas();
  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  if (!data || !refs) return null;
  const ig = data.itemsGuide;
  const q = normalizeText(query);
  const bossMode = mode === 'hardcore' ? 'hardcore' : 'default';

  const changeTab = (t: ItemTab) => {
    setOverworldLimit(PAGE_SIZE);
    setParams((p) => {
      const n = new URLSearchParams(p);
      n.set('tab', t);
      return n;
    }, { replace: true });
  };

  const setQuery = (val: string) => {
    setOverworldLimit(PAGE_SIZE);
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (val) n.set('q', val);
      else n.delete('q');
      return n;
    }, { replace: true });
  };

  const isHcRemoved = (itemName: string) =>
    HC_UNOBTAINABLE_ITEMS.has(itemName.toLowerCase().replace(/\s*\[.*?\]\s*/g, '').trim());

  const tabs: { id: ItemTab; label: string }[] = [
    { id: 'tms', label: `TMs & HMs (${ig.tms.length})` },
    { id: 'tutors', label: `Move Tutors (${ig.tutors.length})` },
    { id: 'mega', label: `Mega Stones (${ig.megaStones.length})` },
    { id: 'z', label: `Z-Crystals (${ig.zCrystals.length})` },
    { id: 'overworld', label: `Overworld (${ig.overworld.length})` },
    { id: 'shops', label: `Shops (${ig.shops.length})` },
    { id: 'care', label: `Care Packages (${ig.carePackages.length})` },
    { id: 'useful', label: 'Shards & Farming' },
  ];

  const filteredTms = ig.tms.filter(
    (tm) => !q || normalizeText(tm.tm).includes(q) || normalizeText(tm.move).includes(q) || normalizeText(tm.location).includes(q),
  );
  const filteredTutors = ig.tutors.filter(
    (t) => !q || normalizeText(t.location).includes(q) || normalizeText(t.npc).includes(q) || t.moves.some((m) => normalizeText(m.name).includes(q)),
  );
  const filteredMegas = ig.megaStones.filter(
    (ms) => !q || normalizeText(ms.item).includes(q) || normalizeText(ms.location).includes(q),
  );
  const filteredZ = ig.zCrystals.filter(
    (z) => !q || normalizeText(z.item).includes(q) || normalizeText(z.location).includes(q),
  );
  const filteredOverworld = ig.overworld.filter(
    (it) => !q || normalizeText(it.item).includes(q) || normalizeText(it.location).includes(q),
  );
  const filteredShops = ig.shops.filter(
    (s) => !q || normalizeText(s.shop).includes(q) || s.items.some((x) => normalizeText(x).includes(q)),
  );
  const filteredCare = ig.carePackages.filter(
    (p) => !q || normalizeText(p.milestone).includes(q) || p.items.some((x) => normalizeText(x).includes(q)),
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Items, TMs &amp; Move Tutors</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Full v4.1 item locations, checklist tracking synced to your Run Tracker, and Hardcore mode swap/ban notices.
        </p>
      </div>

      <div className="surface rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search TM, move, item, Mega Stone, route, or shop..."
            aria-label="Search items, TMs, and tutors"
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => changeTab(t.id)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
                tab === t.id
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'tms' && (
        <div className="surface rounded-2xl p-4 overflow-x-auto">
          {filteredTms.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">No TMs match &ldquo;{query}&rdquo;.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                  <th className="py-2 pr-3 w-10">Got</th>
                  <th className="py-2 pr-3 w-20">TM</th>
                  <th className="py-2 pr-3">Move</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Cat</th>
                  <th className="py-2">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredTms.map((tm) => {
                  const mv = tm.moveId != null ? data.movesById[tm.moveId] : undefined;
                  const got = tracker.tmsCollected.includes(tm.tm);
                  return (
                    <tr key={tm.tm} className={cn('hover:bg-[var(--bg-surface-2)]/60', got && 'opacity-70')}>
                      <td className="py-2 pr-3">
                        <button
                          type="button"
                          onClick={() => toggleTmCollected(tm.tm)}
                          className={cn('cursor-pointer', got ? 'text-emerald-500' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]')}
                          aria-label={`Toggle ${tm.tm}`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      </td>
                      <td className="py-2 pr-3 font-mono-num font-bold text-[var(--accent)]">{tm.tm}</td>
                      <td className="py-2 pr-3 font-bold">
                        {mv ? (
                          <Link to={`/moves/${mv.id}`} className="hover:text-[var(--accent)] hover:underline">
                            {tm.move}
                          </Link>
                        ) : (
                          tm.move
                        )}
                      </td>
                      <td className="py-2 pr-3">{mv && <TypeBadge type={data.typesById[mv.type]} size="xs" />}</td>
                      <td className="py-2 pr-3">{mv && <SplitBadge split={mv.split} />}</td>
                      <td className="py-2 text-[var(--text-secondary)]">
                        {tm.location}
                        {mode === 'hardcore' && tm.move.toLowerCase() === 'psyshock' && (
                          <span className="ml-2 inline-flex items-center gap-1 text-[10px] font-bold text-red-500">
                            <AlertTriangle className="w-3 h-3" /> Given by Sabrina in Hardcore
                          </span>
                        )}
                        {mode === 'hardcore' && tm.move.toLowerCase() === 'trick room' && (
                          <span className="ml-2 inline-flex items-center gap-1 text-[10px] font-bold text-red-500">
                            <AlertTriangle className="w-3 h-3" /> Unavailable / replaced in Hardcore
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'tutors' && (
        filteredTutors.length === 0 ? (
          <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)]">No Move Tutors match &ldquo;{query}&rdquo;.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredTutors.map((t, i) => (
              <div key={i} className="surface rounded-xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-sm">{t.location}</h2>
                    <div className="text-xs text-[var(--text-muted)]">{t.npc}</div>
                  </div>
                  {t.cost && (
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[10px] font-mono-num font-bold shrink-0">
                      {t.cost}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {t.moves.map((m) =>
                    m.moveId ? (
                      <Link
                        key={m.name}
                        to={`/moves/${m.moveId}`}
                        className="px-2 py-1 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-xs font-semibold transition"
                      >
                        {m.name}
                      </Link>
                    ) : (
                      <span
                        key={m.name}
                        className="px-2 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)]"
                      >
                        {m.name}
                      </span>
                    ),
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'mega' && (
        filteredMegas.length === 0 ? (
          <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)]">No Mega Stones match &ldquo;{query}&rdquo;.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredMegas.map((ms) => {
              const got = tracker.megaStonesCollected.includes(ms.item);
              return (
                <div key={ms.item} className={cn('surface rounded-xl p-4 space-y-2', got && 'border-emerald-500/40', mode === 'hardcore' && ms.note && 'border-amber-500/50')}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <ItemSprite name={ms.item} size={22} />
                      {ms.item}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleMegaCollected(ms.item)}
                      className={cn('cursor-pointer', got ? 'text-emerald-500' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]')}
                      aria-label={`Toggle ${ms.item}`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] whitespace-pre-line">{ms.location}</p>
                  {ms.note && (
                    <div className={cn('text-[11px] font-semibold flex items-center gap-1', mode === 'hardcore' ? 'text-red-500' : 'text-amber-700 dark:text-amber-400')}>
                      <AlertTriangle className="w-3 h-3 shrink-0" /> {ms.note}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'z' && (
        filteredZ.length === 0 ? (
          <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)]">No Z-Crystals match &ldquo;{query}&rdquo;.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredZ.map((z) => (
              <div key={z.item} className="surface rounded-xl p-4 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <ItemSprite name={z.item} size={20} />
                  {z.item}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{z.location}</p>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'overworld' && (
        <div className="surface rounded-2xl p-4 space-y-3 overflow-x-auto">
          <div className="text-xs text-[var(--text-muted)]">
            Showing {Math.min(overworldLimit, filteredOverworld.length)} of {filteredOverworld.length} overworld items.
          </div>
          {filteredOverworld.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">No overworld items match &ldquo;{query}&rdquo;.</div>
          ) : (
            <>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                    <th className="py-2 pr-4">Item</th>
                    <th className="py-2 pr-4">Qty</th>
                    <th className="py-2 pr-4">Location</th>
                    <th className="py-2">Bosses Holding ({bossMode})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredOverworld.slice(0, overworldLimit).map((it, i) => {
                    const key = it.item.toLowerCase().replace(/\s+x\d+$/i, '').trim();
                    const holders = (refs.bossesByItem.get(key) ?? []).filter((h) => h.boss.mode === bossMode);
                    const isOpen = expandedItem === `${key}-${i}`;
                    return (
                      <React.Fragment key={i}>
                        <tr className="hover:bg-[var(--bg-surface-2)]/60">
                          <td className="py-2 pr-4 font-semibold">
                            <span className="inline-flex items-center gap-1.5">
                              <ItemSprite name={it.item} size={18} />
                              {it.item}
                            </span>
                            {mode === 'hardcore' && isHcRemoved(it.item) && (
                              <span className="ml-2 inline-flex items-center gap-1 text-[10px] font-bold text-red-500">
                                <AlertTriangle className="w-3 h-3" /> Unobtainable in HC
                              </span>
                            )}
                          </td>
                          <td className="py-2 pr-4 font-mono-num text-[var(--text-muted)]">{it.qty || '—'}</td>
                          <td className="py-2 pr-4 text-[var(--text-secondary)]">{it.location}</td>
                          <td className="py-2 font-mono-num">
                            {holders.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => setExpandedItem(isOpen ? null : `${key}-${i}`)}
                                className="text-[var(--accent)] font-bold hover:underline cursor-pointer"
                              >
                                {holders.length} {isOpen ? '▲' : '▼'}
                              </button>
                            ) : (
                              <span className="text-[var(--text-muted)]">—</span>
                            )}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-[var(--bg-surface-2)]/50">
                            <td colSpan={4} className="p-3">
                              <div className="flex flex-wrap gap-1.5">
                                {holders.slice(0, 20).map((h, hi) => (
                                  <Link
                                    key={hi}
                                    to={`/bosses/${h.boss.id}`}
                                    className="px-2 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] hover:border-[var(--accent)]"
                                  >
                                    <strong>{h.boss.displayName}</strong> · {h.speciesName}
                                  </Link>
                                ))}
                                {holders.length > 20 && <span className="text-[11px] text-[var(--text-muted)] self-center">+{holders.length - 20} more</span>}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
              {filteredOverworld.length > overworldLimit && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setOverworldLimit((l) => l + PAGE_SIZE)}
                    className="px-4 py-2 rounded-lg surface-2 hover:bg-[var(--bg-surface-hover)] text-xs font-semibold cursor-pointer"
                  >
                    Load more ({filteredOverworld.length - overworldLimit} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'shops' && (
        filteredShops.length === 0 ? (
          <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)]">No shops match &ldquo;{query}&rdquo;.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredShops.map((s, i) => (
              <div key={i} className="surface rounded-xl p-4 space-y-2.5">
                <h2 className="font-bold text-sm text-[var(--accent)]">{s.shop}</h2>
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {s.items.map((it, j) => {
                    const tmMatch = /^(TM\s*\d+)/i.exec(it);
                    return (
                      <li key={j} className="flex items-center gap-2 py-0.5 border-b border-[var(--border-subtle)]/50 last:border-0">
                        <ItemSprite name={tmMatch ? 'tm-normal' : it} size={16} />
                        {tmMatch ? (
                          <button
                            type="button"
                            onClick={() => {
                              changeTab('tms');
                              setQuery(tmMatch[1].replace(/\s+/g, ''));
                            }}
                            className="hover:text-[var(--accent)] hover:underline text-left cursor-pointer"
                          >
                            {it}
                          </button>
                        ) : (
                          <span>
                            {it}
                            {mode === 'hardcore' && isHcRemoved(it) && (
                              <span className="ml-1.5 text-[10px] font-bold text-red-500">(Unobtainable in HC)</span>
                            )}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'care' && (
        <div className="space-y-3">
          <div className="rounded-xl p-3.5 bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs text-[var(--text-secondary)]">
            Enable Care Packages by entering <code className="font-mono-num font-bold text-[var(--accent)]">SO2Toxic</code> into the Pallet Town NES console.
          </div>
          {filteredCare.length === 0 ? (
            <div className="surface rounded-xl py-12 text-center text-sm text-[var(--text-muted)]">No Care Packages match &ldquo;{query}&rdquo;.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCare.map((p, i) => (
                <div key={i} className="surface rounded-xl p-4 space-y-2.5">
                  <h2 className="font-bold text-sm">{p.milestone}</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {p.items.map((it, j) => {
                      const hcGone = mode === 'hardcore' && isHcRemoved(it);
                      return (
                        <span
                          key={j}
                          className={cn(
                            'px-2 py-0.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1',
                            hcGone
                              ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400 line-through'
                              : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)]',
                          )}
                          title={hcGone ? 'Unobtainable in Hardcore Mode' : undefined}
                        >
                          {it}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'useful' && (
        <div className="space-y-4">
          {ig.usefulItems.map((sec, i) => (
            <section key={i} className="surface rounded-2xl p-5 space-y-3">
              <h2 className="font-bold text-base">{sec.heading}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {sec.groups.map((g, j) => (
                  <div key={j} className="surface-2 rounded-xl p-3 space-y-1.5">
                    <div className="text-xs font-bold text-[var(--accent)]">{g.label}</div>
                    <ul className="text-xs text-[var(--text-secondary)] space-y-0.5">
                      {g.items.map((x, k) => <li key={k}>{x}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
