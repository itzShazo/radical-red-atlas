import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, Copy, ExternalLink, Footprints, Search } from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import { cn, getLevelCapForMode, normalizeText } from '../lib/utils';

type GuideTab = 'caps' | 'restrictions' | 'codes' | 'evolutions' | 'followers' | 'setup' | 'changelog';
const VALID_TABS = new Set<GuideTab>(['caps', 'restrictions', 'codes', 'evolutions', 'followers', 'setup', 'changelog']);

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const unescaped = text.replace(/\\([!-/:-@[-`{-~])/g, '$1');
  const pattern = /(\[[^\]]+\]\((https?:\/\/[^\s)]+|#[^\s)]+)\)|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(unescaped)) !== null) {
    if (match.index > last) nodes.push(unescaped.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m) {
        const [, lbl, url] = m;
        if (url.startsWith('http')) {
          nodes.push(
            <a
              key={key++}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent)] hover:underline font-medium"
            >
              {lbl.replace(/\*\*/g, '')}
            </a>,
          );
        } else {
          nodes.push(<span key={key++} className="font-medium text-[var(--text-primary)]">{lbl.replace(/\*\*/g, '')}</span>);
        }
      }
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={key++} className="text-[var(--text-primary)] font-semibold">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*')) {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>);
    }
    last = match.index + token.length;
  }
  if (last < unescaped.length) nodes.push(unescaped.slice(last));
  return nodes;
}

const MarkdownPre: React.FC<{ text: string; filter?: string }> = ({ text, filter }) => {
  const [limit, setLimit] = useState(600);
  useEffect(() => setLimit(600), [text, filter]);

  const lines = text.split('\n');
  const q = filter ? normalizeText(filter) : '';
  const visible = q ? lines.filter((l) => normalizeText(l).includes(q)) : lines;

  return (
    <div className="space-y-1 text-xs leading-relaxed text-[var(--text-secondary)]">
      {visible.slice(0, limit).map((raw, i) => {
        if (!raw.trim()) return <div key={i} className="h-1.5" />;
        const leadingSpaces = raw.match(/^\s*/)?.[0].length ?? 0;
        const trimmed = raw.trim();
        if (trimmed.startsWith('### ')) {
          return <h4 key={i} className="text-sm font-bold text-[var(--text-primary)] pt-3">{renderInlineMarkdown(trimmed.slice(4))}</h4>;
        }
        if (trimmed.startsWith('## ')) {
          return <h3 key={i} className="text-base font-extrabold text-[var(--accent)] pt-4 border-t border-[var(--border-subtle)] first:border-0">{renderInlineMarkdown(trimmed.slice(3))}</h3>;
        }
        if (trimmed.startsWith('# ')) {
          return <h2 key={i} className="text-lg font-extrabold text-[var(--text-primary)] pt-2">{renderInlineMarkdown(trimmed.slice(2))}</h2>;
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          const indent = Math.min(3, Math.floor(leadingSpaces / 2));
          const padClass = indent === 0 ? 'pl-4' : indent === 1 ? 'pl-8' : indent === 2 ? 'pl-12' : 'pl-16';
          return (
            <div key={i} className={cn('relative', padClass)}>
              <span className="absolute text-[var(--accent)]" style={{ left: `${indent * 16 + 4}px` }}>•</span>
              {renderInlineMarkdown(trimmed.slice(2))}
            </div>
          );
        }
        if (/^\*\*[^*]+\*\*$/.test(trimmed)) {
          return <h4 key={i} className="text-xs font-bold uppercase tracking-wide text-[var(--text-primary)] pt-2">{trimmed.slice(2, -2)}</h4>;
        }
        return <p key={i}>{renderInlineMarkdown(trimmed)}</p>;
      })}
      {visible.length > limit && (
        <div className="pt-3">
          <button
            type="button"
            onClick={() => setLimit((l) => l + 600)}
            className="px-4 py-1.5 rounded-lg surface-2 hover:bg-[var(--bg-surface-hover)] text-xs font-semibold cursor-pointer"
          >
            Load 600 more lines ({visible.length - limit} remaining)
          </button>
        </div>
      )}
    </div>
  );
};

export const GuidesPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab') as GuideTab | null;
  const tab: GuideTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'caps';

  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const [logSearch, setLogSearch] = useState('');
  const [logVersion, setLogVersion] = useState<'4.1' | '4.0'>('4.1');
  const { data, mode, tracker, toggleCapCleared } = useAtlas();

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!data) return null;

  const selectTab = (t: GuideTab) => {
    setParams((p) => {
      const n = new URLSearchParams(p);
      n.set('tab', t);
      return n;
    });
  };

  const copyCode = (code: string) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopiedCode(code);
        setCopyError(null);
      })
      .catch(() => {
        setCopyError(code);
        setCopiedCode(null);
      })
      .finally(() => {
        timerRef.current = window.setTimeout(() => {
          setCopiedCode(null);
          setCopyError(null);
        }, 1600);
      });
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

  const pokeOverrides = data.restrictions.pokemonAbilityChanges ?? [];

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
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleCapCleared(c.id)}
                        aria-label={`Mark ${c.milestone} cleared`}
                        className="cursor-pointer accent-red-500"
                      />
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
              <h2 className="font-bold text-base">General Ability Replacements ({data.restrictions.abilityChanges.length})</h2>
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
              <h2 className="font-bold text-base">Pokémon-Specific Overrides &amp; Exceptions ({pokeOverrides.length})</h2>
              <div className="space-y-1.5 text-xs">
                {pokeOverrides.map((a, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)]">
                    <span className="font-semibold text-[var(--text-primary)]">{a.target}</span>
                    <span className="text-[var(--text-muted)]">→</span>
                    <span className={cn('font-semibold', a.replacement === 'Unchanged' ? 'text-sky-500' : 'text-emerald-500')}>
                      {a.replacement}
                    </span>
                  </div>
                ))}
              </div>
              {data.restrictions.bannedAbilities.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Also Banned</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {data.restrictions.bannedAbilities.map((ab) => (
                      <span key={ab} className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30 text-xs font-semibold">
                        {ab}
                      </span>
                    ))}
                  </div>
                </div>
              )}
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
                {copyError === c.code && <p className="text-[11px] text-red-500 font-medium">Clipboard unavailable — copy manually.</p>}
              </div>
              <button
                type="button"
                onClick={() => copyCode(c.code)}
                className="p-2 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] shrink-0 cursor-pointer"
                aria-label={`Copy ${c.code}`}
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
                  rel="noopener noreferrer"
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
                aria-label="Search changelog"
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
