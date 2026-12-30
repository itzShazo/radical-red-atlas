import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Search } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { getCrossRefs } from '../lib/data';
import { cn, normalizeText } from '../lib/utils';
import { ItemSprite, SplitBadge, TypeBadge } from '../components/ui';

type ItemTab = 'tms' | 'tutors' | 'overworld' | 'mega' | 'z' | 'shops' | 'care' | 'useful';

export const ItemsPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const initialTab = (params.get('tab') as ItemTab) || 'tms';
  const [tab, setTab] = useState<ItemTab>(initialTab);
  const [query, setQuery] = useState(params.get('q') || '');
  const { data, mode, tracker, toggleTmCollected, toggleMegaCollected } = useAtlas();
  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  if (!data || !refs) return null;
  const ig = data.itemsGuide;
  const q = normalizeText(query);

  const changeTab = (t: ItemTab) => {
    setTab(t);
    setParams((p) => {
      const n = new URLSearchParams(p);
      n.set('tab', t);
      return n;
    });
  };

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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Items, TMs &amp; Move Tutors</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Full v4.1 item locations, checklist tracking synced to your Run Tracker, and Hardcore mode swap notices.
        </p>
      </div>

      <div className="surface rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search TM, move, item, Mega Stone, route, or shop..."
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
              {ig.tms
                .filter(
                  (tm) =>
                    !q ||
                    normalizeText(tm.tm).includes(q) ||
                    normalizeText(tm.move).includes(q) ||
                    normalizeText(tm.location).includes(q),
                )
                .map((tm) => {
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
                        <Link to={mv ? `/moves/${mv.id}` : '#'} className="hover:text-[var(--accent)] hover:underline">
                          {tm.move}
                        </Link>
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
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'tutors' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ig.tutors
            .filter(
              (t) =>
                !q ||
                normalizeText(t.location).includes(q) ||
                normalizeText(t.npc).includes(q) ||
                t.moves.some((m) => normalizeText(m.name).includes(q)),
            )
            .map((t, i) => (
              <div key={i} className="surface rounded-xl p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-sm">{t.location}</h2>
                    <div className="text-xs text-[var(--text-muted)]">{t.npc}</div>
                  </div>
                  {t.cost && (
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[10px] font-mono-num font-bold">
                      {t.cost}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {t.moves.map((m) => (
                    <Link
                      key={m.name}
                      to={m.moveId ? `/moves/${m.moveId}` : '#'}
                      className="px-2 py-1 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-xs font-semibold transition"
                    >
                      {m.name}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}

      {tab === 'mega' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ig.megaStones
            .filter((ms) => !q || normalizeText(ms.item).includes(q) || normalizeText(ms.location).includes(q))
            .map((ms) => {
              const got = tracker.megaStonesCollected.includes(ms.item);
              return (
                <div key={ms.item} className={cn('surface rounded-xl p-4 space-y-2', got && 'border-emerald-500/40')}>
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
                    <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" /> {ms.note}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}

      {tab === 'z' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ig.zCrystals
            .filter((z) => !q || normalizeText(z.item).includes(q) || normalizeText(z.location).includes(q))
            .map((z) => (
              <div key={z.item} className="surface rounded-xl p-4 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <ItemSprite name={z.item} size={20} />
                  {z.item}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{z.location}</p>
              </div>
            ))}
        </div>
      )}

      {tab === 'overworld' && (
        <div className="surface rounded-2xl p-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                <th className="py-2 pr-4">Item</th>
                <th className="py-2 pr-4">Qty</th>
                <th className="py-2 pr-4">Location</th>
                <th className="py-2">Bosses Holding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {ig.overworld
                .filter((it) => !q || normalizeText(it.item).includes(q) || normalizeText(it.location).includes(q))
                .slice(0, 200)
                .map((it, i) => {
                  const usedCount = refs.bossesByItem.get(it.item.toLowerCase())?.length ?? 0;
                  return (
                    <tr key={i} className="hover:bg-[var(--bg-surface-2)]/60">
                      <td className="py-2 pr-4 font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <ItemSprite name={it.item} size={18} />
                          {it.item}
                        </span>
                      </td>
                      <td className="py-2 pr-4 font-mono-num text-[var(--text-muted)]">{it.qty || '—'}</td>
                      <td className="py-2 pr-4 text-[var(--text-secondary)]">{it.location}</td>
                      <td className="py-2 font-mono-num text-[var(--text-muted)]">{usedCount > 0 ? usedCount : '—'}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'shops' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {ig.shops
            .filter((s) => !q || normalizeText(s.shop).includes(q) || s.items.some((x) => normalizeText(x).includes(q)))
            .map((s, i) => (
              <div key={i} className="surface rounded-xl p-4 space-y-2.5">
                <h2 className="font-bold text-sm text-[var(--accent)]">{s.shop}</h2>
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {s.items.map((it, j) => (
                    <li key={j} className="flex items-center gap-2 py-0.5 border-b border-[var(--border-subtle)]/50 last:border-0">
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
      )}

      {tab === 'care' && (
        <div className="space-y-3">
          <div className="rounded-xl p-3.5 bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs text-[var(--text-secondary)]">
            Enable Care Packages by entering <code className="font-mono-num font-bold text-[var(--accent)]">SO2Toxic</code> into the Pallet Town NES console.
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ig.carePackages
              .filter((p) => !q || normalizeText(p.milestone).includes(q) || p.items.some((x) => normalizeText(x).includes(q)))
              .map((p, i) => (
                <div key={i} className="surface rounded-xl p-4 space-y-2.5">
                  <h2 className="font-bold text-sm">{p.milestone}</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {p.items.map((it, j) => (
                      <span key={j} className="px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[11px] font-medium">
                        {it}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
          </div>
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
