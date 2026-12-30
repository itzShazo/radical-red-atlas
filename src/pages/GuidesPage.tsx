import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, Copy, ExternalLink, Footprints, Search } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { cn, getLevelCapForMode, normalizeText } from '../lib/utils';

type GuideTab = 'caps' | 'restrictions' | 'codes' | 'evolutions' | 'followers' | 'setup' | 'changelog';

const MarkdownPre: React.FC<{ text: string; filter?: string }> = ({ text, filter }) => {
  const lines = text.split('\n');
  const q = filter ? normalizeText(filter) : '';
  const visible = q ? lines.filter((l) => normalizeText(l).includes(q)) : lines;

  return (
    <div className="space-y-1 text-xs leading-relaxed text-[var(--text-secondary)]">
      {visible.slice(0, 600).map((raw, i) => {
        const line = raw.replace(/\\([!.*#()_\-[\]])/g, '$1');
        if (!line.trim()) return <div key={i} className="h-1.5" />;
        if (line.startsWith('### ')) {
          return <h4 key={i} className="text-sm font-bold text-[var(--text-primary)] pt-3">{line.slice(4).replace(/\*\*/g, '')}</h4>;
        }
        if (line.startsWith('## ')) {
          return <h3 key={i} className="text-base font-extrabold text-[var(--accent)] pt-4 border-t border-[var(--border-subtle)] first:border-0">{line.slice(3).replace(/\*\*/g, '')}</h3>;
        }
        if (line.startsWith('# ')) {
          return <h2 key={i} className="text-lg font-extrabold text-[var(--text-primary)] pt-2">{line.slice(2).replace(/\*\*/g, '')}</h2>;
        }
        const cleaned = line.replace(/\*\*/g, '').replace(/\*/g, '');
        if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
          return <div key={i} className="pl-4 relative"><span className="absolute left-1 text-[var(--accent)]">•</span>{cleaned.trim().slice(2)}</div>;
        }
        return <p key={i}>{cleaned}</p>;
      })}
      {visible.length > 600 && (
        <p className="pt-2 italic text-[var(--text-muted)]">Showing first 600 lines — use the search box to filter specific changes.</p>
      )}
    </div>
  );
};

export const GuidesPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const initialTab = (params.get('tab') as GuideTab) || 'caps';
  const [tab, setTab] = useState<GuideTab>(initialTab);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [logSearch, setLogSearch] = useState('');
  const [logVersion, setLogVersion] = useState<'4.1' | '4.0'>('4.1');
  const { data, mode, tracker, toggleCapCleared } = useAtlas();

  if (!data) return null;

  const selectTab = (t: GuideTab) => {
    setTab(t);
    setParams((p) => {
      const n = new URLSearchParams(p);
      n.set('tab', t);
      return n;
    });
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1500);
  };

  const tabs: { id: GuideTab; label: string }[] = [
    { id: 'caps', label: 'Level Caps' },
    { id: 'restrictions', label: 'Hardcore & Restricted Rules' },
    { id: 'codes', label: 'Secret Codes' },
    { id: 'evolutions', label: 'Evolution Changes' },
    { id: 'followers', label: 'Followers Guide' },
    { id: 'setup', label: 'Patching & Links' },
    { id: 'changelog', label: 'Changelogs' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Guides, Rules &amp; Reference</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Official Radical Red v4.1 mechanics, level caps, Hardcore restrictions, secret codes, evolution &amp; follower guides, and changelogs.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => selectTab(t.id)}
            className={cn(
              'px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
              tab === t.id
                ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-2)]',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'caps' && (
        <section className="surface rounded-2xl p-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider">
                <th className="py-2 pr-3 w-12">Done</th>
                <th className="py-2 pr-4">Milestone</th>
                <th className="py-2 pr-4 text-right">Easy</th>
                <th className="py-2 pr-4 text-right">Default / Res</th>
                <th className="py-2 pr-4 text-right">Hardcore</th>
                <th className="py-2 text-right">Current Mode</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {data.guides.levelCaps.map((c) => {
                const done = tracker.capsCleared.includes(c.id);
                return (
                  <tr key={c.id} className={cn('hover:bg-[var(--bg-surface-2)]/60', done && 'opacity-65')}>
                    <td className="py-2.5 pr-3">
                      <input type="checkbox" checked={done} onChange={() => toggleCapCleared(c.id)} className="cursor-pointer accent-red-500" />
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-[var(--text-primary)]">{c.milestone}</td>
                    <td className="py-2.5 pr-4 font-mono-num text-right text-emerald-500">{c.easyCap}</td>
                    <td className="py-2.5 pr-4 font-mono-num text-right">{c.defaultCap}</td>
                    <td className="py-2.5 pr-4 font-mono-num text-right text-red-500 font-bold">{c.hardcoreCap}</td>
                    <td className="py-2.5 font-mono-num text-right font-extrabold text-[var(--accent)]">
                      Lv. {getLevelCapForMode(c, mode)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'restrictions' && (
        <div className="space-y-4">
          <section className="surface rounded-2xl p-5 space-y-2.5">
            <h2 className="font-bold text-base">Hardcore General Changes</h2>
            <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              {data.restrictions.generalChanges.map((g, i) => (
                <li key={i} className="flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                  <span>{g}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="surface rounded-2xl p-5 space-y-3">
              <h2 className="font-bold text-base">Ability Changes ({data.restrictions.abilityChanges.length})</h2>
              <div className="space-y-1.5 text-xs">
                {data.restrictions.abilityChanges.map((a, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                    <span className="font-semibold text-red-500">{a.banned}</span>
                    <span className="text-[var(--text-muted)]">→</span>
                    <span className="font-semibold text-emerald-500">{a.replacement}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="surface rounded-2xl p-5 space-y-3">
              <h2 className="font-bold text-base">Fully Banned Abilities ({data.restrictions.bannedAbilities.length})</h2>
              <div className="flex flex-wrap gap-1.5">
                {data.restrictions.bannedAbilities.map((ab) => (
                  <span key={ab} className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 text-xs font-semibold">
                    {ab}
                  </span>
                ))}
              </div>
            </section>
          </div>

          <section className="surface rounded-2xl p-5 space-y-4">
            <h2 className="font-bold text-base">Banned Moves in Restricted / Hardcore</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.restrictions.bannedMoves.map((cat) => (
                <div key={cat.category} className="surface-2 rounded-xl p-3.5 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                    {cat.category} ({cat.moves.length})
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {cat.moves.map((mv) => (
                      <span key={mv} className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px]">
                        {mv}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="surface rounded-2xl p-5 space-y-3">
            <h2 className="font-bold text-base">Toxic &amp; Leech Seed Allowed Exceptions ({data.restrictions.bannedPokemon.length})</h2>
            <p className="text-xs text-[var(--text-muted)]">Subpar Pokémon exempted from the Toxic/Leech Seed ban in Restricted/Hardcore Mode:</p>
            <div className="flex flex-wrap gap-1.5">
              {data.restrictions.bannedPokemon.map((p) => (
                <span key={p} className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-medium">
                  {p}
                </span>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'codes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.guides.secretCodes.map((c) => (
            <div key={`${c.place}-${c.code}`} className="surface rounded-xl p-4 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono-num text-sm font-extrabold text-[var(--accent)]">{c.code}</code>
                  <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                    {c.place}
                  </span>
                  {c.category && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300">
                      {c.category}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{c.description}</p>
              </div>
              <button
                type="button"
                onClick={() => copyCode(c.code)}
                className="p-2 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] shrink-0 cursor-pointer"
                title="Copy code"
              >
                {copiedCode === c.code ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'evolutions' && (
        <section className="surface rounded-2xl p-6">
          <MarkdownPre text={data.guides.evolutionChangesMd} />
        </section>
      )}

      {tab === 'followers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="surface rounded-2xl p-5 space-y-3">
              <h2 className="font-bold text-base flex items-center gap-2"><Footprints className="w-4 h-4 text-emerald-500" /> Location Item Pickups</h2>
              {data.guides.followerItems.map((fi, i) => (
                <div key={i} className="surface-2 rounded-xl p-3 text-xs space-y-0.5">
                  <div className="font-bold text-[var(--text-primary)]">{fi.reward} — {fi.location}</div>
                  <div className="text-[var(--text-secondary)]">Requires: {fi.requirement}</div>
                  {fi.note && <div className="text-red-500 font-semibold">{fi.note}</div>}
                </div>
              ))}
            </section>
            <section className="surface rounded-2xl p-5 space-y-3">
              <h2 className="font-bold text-base">NPC Follower Rewards</h2>
              {data.guides.followerNpcs.map((n, i) => (
                <div key={i} className="surface-2 rounded-xl p-3 text-xs flex items-center justify-between">
                  <span className="font-bold">{n.pokemon}</span>
                  <span className="text-[var(--text-secondary)]">{n.location}</span>
                </div>
              ))}
            </section>
          </div>
          <section className="surface rounded-2xl p-6">
            <MarkdownPre text={data.guides.followerGuideMd} />
          </section>
        </div>
      )}

      {tab === 'setup' && (
        <div className="space-y-4">
          <div className="rounded-xl p-4 bg-red-500/10 border border-red-500/30 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <div className="text-xs text-[var(--text-secondary)]">
              <strong className="text-red-500">DO NOT USE ECLIPSE EMULATOR:</strong> You will not be able to finish Radical Red due to softlocks in mandatory battles.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.guides.emulators.map((em) => (
              <section key={em.platform} className="surface rounded-xl p-4 space-y-2">
                <h2 className="font-bold text-base">{em.platform}</h2>
                <ul className="text-xs text-[var(--text-secondary)] space-y-1">
                  {em.recommended.map((r) => <li key={r}>• {r}</li>)}
                </ul>
                {em.note && <p className="text-[11px] font-semibold text-red-500">{em.note}</p>}
              </section>
            ))}
          </div>

          <section className="surface rounded-2xl p-5 space-y-3">
            <h2 className="font-bold text-base">Official Tools &amp; Community Links</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.guides.externalLinks.map((lk) => (
                <a
                  key={lk.url}
                  href={lk.url}
                  target="_blank"
                  rel="noreferrer"
                  className="surface-2 rounded-xl p-3.5 hover:border-[var(--accent)] transition space-y-1 group"
                >
                  <div className="flex items-center justify-between gap-2 font-bold text-sm group-hover:text-[var(--accent)]">
                    {lk.title}
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{lk.description}</p>
                </a>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'changelog' && (
        <section className="surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1 p-1 rounded-lg surface-2">
              {(['4.1', '4.0'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setLogVersion(v)}
                  className={cn(
                    'px-3 py-1 rounded text-xs font-semibold cursor-pointer',
                    logVersion === v ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]',
                  )}
                >
                  {v === '4.1' ? 'v4.1 Changelog' : 'Up to v4.0'}
                </button>
              ))}
            </div>
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search changelog lines..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>
          <MarkdownPre
            text={logVersion === '4.1' ? data.guides.changelog41Md : data.guides.changelogUpTo40Md}
            filter={logSearch}
          />
        </section>
      )}
    </div>
  );
};
