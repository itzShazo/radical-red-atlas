import React, { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, Plus, RotateCcw, Search, Trash2, Upload } from 'lucide-react';
import { useAtlas, type EncounterStatus } from '../context/AtlasContext';
import { getCrossRefs } from '../lib/data';
import { cn, compareLocations, getLevelCapForMode, normalizeText, slugRoute } from '../lib/utils';
import { ItemSprite, ModePill, PokemonSprite } from '../components/ui';

type TrackerTab = 'caps' | 'bosses' | 'encounters' | 'tms' | 'megas';

export const TrackerPage: React.FC = () => {
  const {
    data,
    mode,
    tracker,
    setRunMeta,
    toggleCapCleared,
    toggleBossBeaten,
    toggleTmCollected,
    toggleMegaCollected,
    setEncounterLog,
    importTracker,
    resetTracker,
  } = useAtlas();
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<TrackerTab>('caps');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'done' | 'todo'>('all');
  const [msg, setMsg] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);

  // Manual encounter logger state
  const [newLoc, setNewLoc] = useState('');
  const [newMon, setNewMon] = useState('');
  const [newNick, setNewNick] = useState('');
  const [newStatus, setNewStatus] = useState<EncounterStatus>('caught');
  const [newShiny, setNewShiny] = useState(false);

  const refs = useMemo(() => (data ? getCrossRefs(data) : null), [data]);

  if (!data || !refs) return null;

  const activeBossMode = mode === 'hardcore' ? 'hardcore' : 'default';
  const modeBosses = data.bosses.filter((b) => b.mode === activeBossMode);
  const totalCaps = data.guides.levelCaps.length;
  const totalBosses = modeBosses.length;
  const totalTms = data.itemsGuide.tms.length;
  const totalMegas = data.itemsGuide.megaStones.length;

  const encounterEntries = Object.entries(tracker.encounters).sort(([a], [b]) => compareLocations(a, b));
  const deadCount = encounterEntries.filter(([, e]) => e.status === 'dead').length;
  const boxedCount = encounterEntries.filter(([, e]) => e.status === 'boxed').length;
  const activeCount = encounterEntries.filter(([, e]) => e.status === 'caught' || e.status === 'alive').length;
  const q = normalizeText(search);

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
      .catch(() => showMsg('Failed to read file.', 'error'));
  };

  const handleAddEncounter = (e: React.FormEvent) => {
    e.preventDefault();
    const loc = newLoc.trim();
    const mon = newMon.trim();
    if (!loc || !mon) return;
    const matchSp = data.species.find(
      (s) => normalizeText(s.displayName) === normalizeText(mon) || normalizeText(s.key) === normalizeText(mon) || normalizeText(s.name) === normalizeText(mon),
    );
    setEncounterLog(loc, {
      pokemon: matchSp ? matchSp.displayName : mon,
      speciesId: matchSp?.id,
      nickname: newNick.trim() || undefined,
      status: newStatus,
      shiny: newShiny || undefined,
    });
    setNewLoc('');
    setNewMon('');
    setNewNick('');
    setNewShiny(false);
    showMsg(`Logged ${matchSp ? matchSp.displayName : mon} at ${loc}`, 'success');
  };

  const statusColors: Record<EncounterStatus, string> = {
    caught: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    alive: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    boxed: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    dead: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30',
    missed: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
  };

  const summaryCards: { id: TrackerTab; label: string; val: string; pct: number; color: string }[] = [
    { id: 'caps', label: 'Level Caps', val: `${tracker.capsCleared.length}/${totalCaps}`, pct: (tracker.capsCleared.length / Math.max(1, totalCaps)) * 100, color: 'bg-[var(--accent)]' },
    { id: 'bosses', label: 'Bosses Beaten', val: `${tracker.bossesBeaten.length}/${totalBosses}`, pct: (tracker.bossesBeaten.length / Math.max(1, totalBosses)) * 100, color: 'bg-amber-500' },
    { id: 'tms', label: 'TMs Collected', val: `${tracker.tmsCollected.length}/${totalTms}`, pct: (tracker.tmsCollected.length / Math.max(1, totalTms)) * 100, color: 'bg-sky-500' },
    { id: 'megas', label: 'Mega Stones', val: `${tracker.megaStonesCollected.length}/${totalMegas}`, pct: (tracker.megaStonesCollected.length / Math.max(1, totalMegas)) * 100, color: 'bg-emerald-500' },
  ];

  const switchTab = (next: TrackerTab) => {
    setTab(next);
    setSearch('');
    setFilterMode('all');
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

      {/* Run Meta + Clickable Interactive Stat Cards */}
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
              list="rr-species-datalist"
              value={tracker.starter}
              onChange={(e) => setRunMeta({ starter: e.target.value })}
              placeholder="e.g. Mudkip, Sprigatito..."
              className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-sm outline-none focus:border-[var(--accent)]"
            />
          </label>
        </div>

        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {summaryCards.map((stat) => (
            <button
              key={stat.id}
              type="button"
              onClick={() => switchTab(stat.id)}
              className={cn(
                'surface rounded-2xl p-4 flex flex-col justify-between gap-2 text-left transition cursor-pointer',
                tab === stat.id ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/40' : 'hover:border-[var(--border-strong)]',
              )}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{stat.label}</div>
              <div className="font-mono-num text-xl sm:text-2xl font-extrabold">{stat.val}</div>
              <div className="h-1.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden w-full">
                <div className={`h-full rounded-full ${stat.color}`} style={{ width: `${Math.min(100, Math.round(stat.pct))}%` }} />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Checklist Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {([
          ['caps', `Level Caps (${tracker.capsCleared.length}/${totalCaps})`],
          ['encounters', `Encounters (${encounterEntries.length})`],
          ['bosses', `Bosses (${tracker.bossesBeaten.length})`],
          ['tms', `TMs & HMs (${tracker.tmsCollected.length}/${totalTms})`],
          ['megas', `Mega Stones (${tracker.megaStonesCollected.length}/${totalMegas})`],
        ] as [TrackerTab, string][]).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => switchTab(k)}
            className={cn(
              'px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
              tab === k
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-2)]',
            )}
          >
            {lbl}
          </button>
        ))}
      </div>

      {(tab === 'bosses' || tab === 'tms' || tab === 'megas') && (
        <div className="surface rounded-xl p-3 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${tab}...`}
              aria-label={`Search ${tab}`}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--accent)]"
            />
          </div>
          {(['all', 'todo', 'done'] as const).map((fm) => (
            <button
              key={fm}
              type="button"
              onClick={() => setFilterMode(fm)}
              className={cn(
                'px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize border cursor-pointer',
                filterMode === fm
                  ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
              )}
            >
              {fm === 'todo' ? 'Remaining' : fm === 'done' ? 'Completed' : 'All'}
            </button>
          ))}
        </div>
      )}

      {/* Level Caps Checklist */}
      {tab === 'caps' && (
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
      )}

      {/* Bosses Checklist */}
      {tab === 'bosses' && (
        <section className="surface rounded-2xl p-5 space-y-3">
          <h2 className="font-bold text-base capitalize">{activeBossMode} Mode Bosses</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {modeBosses
              .filter((b) => {
                const done = tracker.bossesBeaten.includes(b.id);
                if (filterMode === 'done' && !done) return false;
                if (filterMode === 'todo' && done) return false;
                if (q && !normalizeText(b.displayName).includes(q) && !normalizeText(b.category).includes(q)) return false;
                return true;
              })
              .map((b) => {
                const done = tracker.bossesBeaten.includes(b.id);
                return (
                  <div
                    key={b.id}
                    className={cn(
                      'flex items-center justify-between gap-2 p-3 rounded-xl border transition',
                      done ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)]',
                    )}
                  >
                    <div className="min-w-0">
                      <Link to={`/bosses/${b.id}`} className="font-bold text-xs text-[var(--text-primary)] hover:text-[var(--accent)] block truncate">
                        {b.displayName}
                      </Link>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {b.category}{b.subtitle ? ` · ${b.subtitle}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleBossBeaten(b.id)}
                      aria-label={`Toggle ${b.displayName} beaten`}
                      className={cn('p-1 rounded cursor-pointer shrink-0', done ? 'text-emerald-500' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]')}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* TMs Checklist */}
      {tab === 'tms' && (
        <section className="surface rounded-2xl p-5 space-y-3">
          <h2 className="font-bold text-base">TMs &amp; HMs Checklist</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {data.itemsGuide.tms
              .filter((tm) => {
                const got = tracker.tmsCollected.includes(tm.tm);
                if (filterMode === 'done' && !got) return false;
                if (filterMode === 'todo' && got) return false;
                if (q && !normalizeText(tm.tm).includes(q) && !normalizeText(tm.move).includes(q) && !normalizeText(tm.location).includes(q)) return false;
                return true;
              })
              .map((tm) => {
                const got = tracker.tmsCollected.includes(tm.tm);
                return (
                  <button
                    key={tm.tm}
                    type="button"
                    onClick={() => toggleTmCollected(tm.tm)}
                    className={cn(
                      'flex items-start justify-between gap-2 p-3 rounded-xl border text-left transition cursor-pointer',
                      got ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold">
                        <span className="font-mono-num text-[var(--accent)]">{tm.tm}</span> {tm.move}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">{tm.location}</div>
                    </div>
                    <CheckCircle2 className={cn('w-4 h-4 shrink-0 mt-0.5', got ? 'text-emerald-500' : 'text-[var(--text-muted)]')} />
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Mega Stones Checklist */}
      {tab === 'megas' && (
        <section className="surface rounded-2xl p-5 space-y-3">
          <h2 className="font-bold text-base">Mega Stones Checklist</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {data.itemsGuide.megaStones
              .filter((ms) => {
                const got = tracker.megaStonesCollected.includes(ms.item);
                if (filterMode === 'done' && !got) return false;
                if (filterMode === 'todo' && got) return false;
                if (q && !normalizeText(ms.item).includes(q) && !normalizeText(ms.location).includes(q)) return false;
                return true;
              })
              .map((ms) => {
                const got = tracker.megaStonesCollected.includes(ms.item);
                return (
                  <button
                    key={ms.item}
                    type="button"
                    onClick={() => toggleMegaCollected(ms.item)}
                    className={cn(
                      'flex items-start justify-between gap-2 p-3 rounded-xl border text-left transition cursor-pointer',
                      got ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-[var(--bg-surface-2)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                    )}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <ItemSprite name={ms.item} size={18} />
                      <div className="min-w-0">
                        <div className="text-xs font-bold">{ms.item}</div>
                        <div className="text-[10px] text-[var(--text-muted)] line-clamp-2">{ms.location.replace(/\n/g, ' ')}</div>
                      </div>
                    </div>
                    <CheckCircle2 className={cn('w-4 h-4 shrink-0 mt-0.5', got ? 'text-emerald-500' : 'text-[var(--text-muted)]')} />
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Encounters + Manual Logger */}
      {tab === 'encounters' && (
        <section className="surface rounded-2xl p-5 space-y-5">
          <div>
            <h2 className="font-bold text-base">Route Encounters ({encounterEntries.length})</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {activeCount} active · {boxedCount} boxed · {deadCount} fainted.
            </p>
          </div>

          <form onSubmit={handleAddEncounter} className="surface-2 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
            <label className="space-y-1 lg:col-span-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Location / Route</span>
              <input
                list="rr-locations-datalist"
                value={newLoc}
                onChange={(e) => setNewLoc(e.target.value)}
                placeholder="e.g. Route 1, Viridian Forest..."
                required
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Pokémon</span>
              <input
                list="rr-species-datalist"
                value={newMon}
                onChange={(e) => setNewMon(e.target.value)}
                placeholder="e.g. Poochyena..."
                required
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--accent)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Nickname</span>
              <input
                value={newNick}
                onChange={(e) => setNewNick(e.target.value)}
                placeholder="Optional..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--accent)]"
              />
            </label>
            <div className="flex items-end gap-1.5">
              <label className="space-y-1 flex-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Status</span>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as EncounterStatus)}
                  className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                >
                  <option value="caught">Caught</option>
                  <option value="alive">Alive</option>
                  <option value="boxed">Boxed</option>
                  <option value="dead">Dead</option>
                  <option value="missed">Missed</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => setNewShiny((s) => !s)}
                title="Mark as shiny"
                className={cn(
                  'px-2 py-1.5 rounded-lg border text-xs font-bold cursor-pointer',
                  newShiny ? 'bg-amber-500/20 text-amber-500 border-amber-500/40' : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)]',
                )}
              >
                ★
              </button>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold cursor-pointer h-[30px]"
            >
              <Plus className="w-3.5 h-3.5" /> Log
            </button>
          </form>

          {encounterEntries.length === 0 ? (
            <div className="surface-2 rounded-xl py-10 text-center text-xs text-[var(--text-muted)]">
              No encounters logged yet. Add one above or from any <Link to="/locations" className="text-[var(--accent)] font-semibold hover:underline">Location page</Link>!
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
      )}

      {/* Shared Datalists */}
      <datalist id="rr-species-datalist">
        {data.species.filter((s) => !s.isMega).map((s) => (
          <option key={s.id} value={s.displayName} />
        ))}
      </datalist>
      <datalist id="rr-locations-datalist">
        {refs.locationsList.map((l) => (
          <option key={l.name} value={l.name} />
        ))}
      </datalist>
    </div>
  );
};
