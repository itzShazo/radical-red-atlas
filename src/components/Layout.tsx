import React, { useEffect, useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Backpack,
  BookOpen,
  Calculator,
  ClipboardCheck,
  Compass,
  Egg,
  Eye,
  EyeOff,
  Home,
  MapPin,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import { useAtlas } from '../context/AtlasContext';
import type { GameMode } from '../types';
import { cn, getModeLabel } from '../lib/utils';
import { CommandPalette } from './CommandPalette';

const NAV = [
  { to: '/', label: 'Overview', icon: Home, end: true },
  { to: '/pokedex', label: 'Pokédex', icon: Sparkles },
  { to: '/bosses', label: 'Bosses', icon: Swords },
  { to: '/calc', label: 'Battle & AI Calc', icon: Calculator },
  { to: '/locations', label: 'Locations & Raids', icon: MapPin },
  { to: '/items', label: 'Items, TMs & Tutors', icon: Backpack },
  { to: '/moves', label: 'Moves', icon: Zap },
  { to: '/abilities', label: 'Abilities', icon: Compass },
  { to: '/eggs', label: 'Wonder Eggs', icon: Egg },
  { to: '/guides', label: 'Guides & Codes', icon: BookOpen },
  { to: '/tracker', label: 'Run Tracker', icon: ClipboardCheck },
];

const MODES: GameMode[] = ['easy', 'default', 'restricted', 'hardcore'];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data, theme, toggleTheme, mode, setMode, hideSpoilers, toggleSpoilers, setSearchOpen, tracker } = useAtlas();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const totalCaps = data?.guides.levelCaps.length ?? 18;
  const hasTrackerActivity =
    tracker.capsCleared.length > 0 ||
    tracker.bossesBeaten.length > 0 ||
    tracker.tmsCollected.length > 0 ||
    Object.keys(tracker.encounters).length > 0;

  // Lock background scroll & close on Escape when mobile drawer is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  const navContent = (onClickItem?: () => void) => (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 h-16 border-b border-[var(--border-subtle)] shrink-0">
        <Link to="/" onClick={onClickItem} className="flex items-center gap-2.5">
          <span className="relative w-7 h-7 rounded-full border-2 border-slate-900 dark:border-slate-100 overflow-hidden shrink-0 shadow-sm">
            <span className="block h-1/2 bg-[var(--accent)]" />
            <span className="block h-1/2 bg-white" />
            <span className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[2px] bg-slate-900" />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white border-2 border-slate-900" />
          </span>
          <div className="leading-tight">
            <div className="font-extrabold text-sm tracking-tight text-[var(--text-primary)]">
              Radical Red <span className="text-[var(--accent)]">Atlas</span>
            </div>
            <div className="text-[10px] font-mono-num uppercase tracking-widest text-[var(--text-muted)]">
              v4.1 Wiki
            </div>
          </div>
        </Link>
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-lg hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] cursor-pointer"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-0.5" aria-label="Main navigation">
        {NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClickItem}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition',
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]',
                )
              }
            >
              <span className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </span>
              {item.to === '/tracker' && hasTrackerActivity && (
                <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--bg-surface-2)] text-[var(--text-secondary)]">
                  {tracker.capsCleared.length}/{totalCaps}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[var(--border-subtle)] space-y-2.5 shrink-0">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5 px-1">
            Difficulty Mode
          </div>
          <div className="grid grid-cols-2 gap-1">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={cn(
                  'px-2 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer border',
                  mode === m
                    ? m === 'hardcore'
                      ? 'bg-red-600 text-white border-red-600'
                      : m === 'restricted'
                        ? 'bg-amber-700 text-white border-amber-700'
                        : m === 'easy'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-[var(--accent)] text-white border-[var(--accent)]'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
                )}
              >
                {getModeLabel(m)}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] px-1">
          <span>Data: Official RR v4.1 Docs</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-page)] text-[var(--text-primary)]">
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] sticky top-0 h-screen">
        {navContent()}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[82vw] bg-[var(--bg-surface)] h-full shadow-2xl border-r border-[var(--border-subtle)]">
            {navContent(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-[var(--bg-surface-2)] text-[var(--text-secondary)] cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2.5 w-full max-w-md px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-left text-sm text-[var(--text-muted)] transition cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1">Search Pokémon, bosses, routes, TMs...</span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono-num text-[10px] font-semibold text-[var(--text-muted)]">
                Ctrl+K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleSpoilers}
              title={hideSpoilers ? 'Late-game & postgame spoilers are hidden' : 'Spoilers are visible'}
              aria-pressed={hideSpoilers}
              className={cn(
                'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer',
                hideSpoilers
                  ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/35'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
              )}
            >
              {hideSpoilers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{hideSpoilers ? 'Spoilers Off' : 'Spoilers On'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="p-2 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] transition cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>

        <footer className="border-t border-[var(--border-subtle)] px-4 sm:px-6 py-4 text-xs text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
          <span>Radical Red Atlas · Built from official Pokémon Radical Red v4.1 Documentation &amp; Pokédex data.</span>
          <a
            href="https://github.com/itzShazo/radical-red-atlas"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--accent)] font-medium transition"
          >
            GitHub Repository
          </a>
        </footer>
      </div>

      <CommandPalette />
    </div>
  );
};
