import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useAtlas, type EncounterStatus } from '../context/AtlasContext';
import { cn, getLevelCapForMode, slugRoute } from '../lib/utils';
import { ModePill, PokemonSprite } from '../components/ui';

export const TrackerPage: React.FC = () => {
  const {
    data,
    mode,
    tracker,
    setRunMeta,
    toggleCapCleared,
    setEncounterLog,
    importTracker,
    resetTracker,
  } = useAtlas();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  if (!data) return null;

  const activeBossMode = mode === 'hardcore' ? 'hardcore' : 'default';
  const totalCaps = data.guides.levelCaps.length;
  const totalBosses = data.bosses.filter((b) => b.mode === activeBossMode).length;
  const totalTms = data.itemsGuide.tms.length;
  const totalMegas = data.itemsGuide.megaStones.length;
  const encounterEntries = Object.entries(tracker.encounters).sort(([a], [b]) => a.localeCompare(b));
  const deadCount = encounterEntries.filter(([, e]) => e.status === 'dead').length;
  const boxedCount = encounterEntries.filter(([, e]) => e.status === 'boxed').length;
  const activeCount = encounterEntries.filter(([, e]) => e.status === 'caught' || e.status === 'alive').length;

  const showMsg = (text: string, kind: 'success' | 'error') => {
    setMsg({ text, kind });
    window.setTimeout(() => setMsg(null), 2600);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(tracker, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tracker.runName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'radical-red-run'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (file?: File | null) => {
    if (!file) return;
    file
      .text()
      .then((txt) => {
        const ok = importTracker(txt);
        showMsg(ok ? 'Run imported successfully!' : 'Invalid tracker JSON file.', ok ? 'success' : 'error');
      })
      .catch(() => {
        showMsg('Failed to read file.', 'error');
      });
  };

  const statusColors: Record<EncounterStatus, string> = {
    caught: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    alive: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    boxed: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    dead: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30',
    missed: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Run / Nuzlocke Tracker</h1>
            <ModePill mode={mode} />
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Saved automatically in your browser&rsquo;s <code className="font-mono-num">localStorage</code>. Export JSON anytime for backup.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold surface hover:border-[var(--border-strong)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold surface hover:border-[var(--border-strong)] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              handleImport(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Reset all run tracker data?')) resetTracker();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500/20 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={cn(
            'px-4 py-2.5 rounded-xl border text-xs font-semibold',
            msg.kind === 'error'
              ? 'bg-red-500/15 border-red-500/30 text-red-600 dark:text-red-400'
              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300',
          )}
        >
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="surface rounded-2xl p-5 space-y-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Run Name</span>
            <input
              value={tracker.runName}
              onChange={(e) => setRunMeta({ runName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm font-semibold outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Starter Chosen</span>
            <input
              value={tracker.starter}
              onChange={(e) => setRunMeta({ starter: e.target.value })}
              placeholder="e.g. Mudkip, Sprigatito..."
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>
        </div>

        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Level Caps', val: `${tracker.capsCleared.length}/${totalCaps}`, pct: (tracker.capsCleared.length / Math.max(1, totalCaps)) * 100, color: 'bg-[var(--accent)]', to: '/guides?tab=caps' },
            { label: 'Bosses Beaten', val: `${tracker.bossesBeaten.length}/${totalBosses}`, pct: (tracker.bossesBeaten.length / Math.max(1, totalBosses)) * 100, color: 'bg-amber-500', to: '/bosses' },
            { label: 'TMs Collected', val: `${tracker.tmsCollected.length}/${totalTms}`, pct: (tracker.tmsCollected.length / Math.max(1, totalTms)) * 100, color: 'bg-sky-500', to: '/items?tab=tms' },
            { label: 'Mega Stones', val: `${tracker.megaStonesCollected.length}/${totalMegas}`, pct: (tracker.megaStonesCollected.length / Math.max(1, totalMegas)) * 100, color: 'bg-emerald-500', to: '/items?tab=mega' },
          ].map((stat) => (
            <Link
              key={stat.label}
              to={stat.to}
              className="surface rounded-2xl p-4 flex flex-col justify-between gap-2 hover:border-[var(--border-strong)] transition"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{stat.label}</div>
              <div className="font-mono-num text-xl sm:text-2xl font-extrabold">{stat.val}</div>
              <div className="h-1.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                <div className={`h-full rounded-full ${stat.color}`} style={{ width: `${Math.min(100, Math.round(stat.pct))}%` }} />
              </div>
            </Link>
          ))}
        </div>
      </div>

      <section className="surface rounded-2xl p-5 space-y-3">
        <h2 className="font-bold text-base">Progression &amp; Level Cap Checklist</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {data.guides.levelCaps.map((c) => {
            const done = tracker.capsCleared.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleCapCleared(c.id)}
                className={cn(
                  'flex items-center justify-between gap-2 p-3 rounded-xl border text-left transition cursor-pointer',
                  done
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className={cn('w-4 h-4 shrink-0', done ? 'text-emerald-500' : 'text-[var(--text-muted)]')} />
                  <span className="text-xs font-semibold truncate">{c.milestone}</span>
                </div>
                <span className="font-mono-num text-xs font-bold text-[var(--accent)] shrink-0">
                  Lv. {getLevelCapForMode(c, mode)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-base">Route Encounters ({encounterEntries.length})</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {activeCount} active · {boxedCount} boxed · {deadCount} fainted. Log encounters from any{' '}
              <Link to="/locations" className="text-[var(--accent)] font-semibold hover:underline">Location page</Link>.
            </p>
          </div>
        </div>

        {encounterEntries.length === 0 ? (
          <div className="surface-2 rounded-xl py-10 text-center text-xs text-[var(--text-muted)]">
            No encounters logged yet. Open any route in <Link to="/locations" className="text-[var(--accent)] font-semibold hover:underline">Locations</Link> to log your catch!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                  <th className="py-2 pr-4">Location</th>
                  <th className="py-2 pr-4">Pokémon</th>
                  <th className="py-2 pr-4">Nickname</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {encounterEntries.map(([loc, log]) => {
                  const sp = log.speciesId != null ? data.speciesById[log.speciesId] : undefined;
                  return (
                    <tr key={loc}>
                      <td className="py-2 pr-4 font-semibold">
                        <Link to={`/locations/${slugRoute(loc)}`} className="text-[var(--accent)] hover:underline">
                          {loc}
                        </Link>
                      </td>
                      <td className="py-2 pr-4">
                        {sp ? (
                          <Link to={`/pokedex/${sp.id}`} className="inline-flex items-center gap-2 font-bold hover:text-[var(--accent)]">
                            <PokemonSprite species={sp} alt={log.pokemon} size={28} />
                            {log.pokemon}{log.shiny ? ' ★' : ''}
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-2 font-bold">{log.pokemon}{log.shiny ? ' ★' : ''}</span>
                        )}
                      </td>
                      <td className="py-2 pr-4">
                        <input
                          value={log.nickname || ''}
                          onChange={(e) => setEncounterLog(loc, { ...log, nickname: e.target.value })}
                          placeholder="Nickname..."
                          aria-label={`Nickname for ${log.pokemon}`}
                          className="px-2 py-1 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs w-32"
                        />
                      </td>
                      <td className="py-2 pr-4">
                        <select
                          value={log.status}
                          onChange={(e) => setEncounterLog(loc, { ...log, status: e.target.value as EncounterStatus })}
                          aria-label={`Status for ${log.pokemon}`}
                          className={cn('px-2 py-1 rounded border text-xs font-semibold capitalize', statusColors[log.status])}
                        >
                          <option value="caught">Caught</option>
                          <option value="alive">Alive</option>
                          <option value="boxed">Boxed</option>
                          <option value="dead">Dead</option>
                          <option value="missed">Missed</option>
                        </select>
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Remove ${log.pokemon} from ${loc}?`)) setEncounterLog(loc, null);
                          }}
                          className="p-1 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                          aria-label={`Remove ${log.pokemon} from ${loc}`}
                          title="Remove encounter"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
