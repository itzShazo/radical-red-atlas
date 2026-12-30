import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Shield, Sparkles, Sword, Zap, AlertTriangle } from 'lucide-react';
import type { GameMode, PokemonType, SpeciesEntry } from '../types';
import { cn, getItemSpriteUrl, getPokemonSpriteById, getPokemonSpriteUrl, getStatTotalColor } from '../lib/utils';

export const TypeBadge: React.FC<{ type?: PokemonType; size?: 'xs' | 'sm' | 'md'; className?: string }> = ({
  type,
  size = 'sm',
  className,
}) => {
  if (!type) return null;
  const pad =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[10px]'
      : size === 'md'
        ? 'px-3 py-1 text-xs'
        : 'px-2 py-0.5 text-[11px]';
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded font-semibold uppercase tracking-wide text-white shadow-sm select-none whitespace-nowrap',
        pad,
        className,
      )}
      style={{ backgroundColor: type.color, textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}
    >
      {type.name}
    </span>
  );
};

export const PokemonSprite: React.FC<{
  species?: SpeciesEntry | null;
  spriteId?: number | null;
  alt: string;
  size?: number;
  className?: string;
}> = ({ species, spriteId, alt, size = 48, className }) => {
  const src = species ? getPokemonSpriteUrl(species) : getPokemonSpriteById(spriteId);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-lg bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold text-xs shrink-0 border border-[var(--border-subtle)]',
          className,
        )}
        style={{ width: size, height: size }}
        title={alt}
      >
        {alt.slice(0, 2).toUpperCase()}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className={cn('pixelated object-contain shrink-0', className)}
      style={{ width: size, height: size }}
    />
  );
};

export const ItemSprite: React.FC<{ name: string; size?: number; className?: string }> = ({
  name,
  size = 20,
  className,
}) => {
  const url = getItemSpriteUrl(name);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || failedUrl === url) {
    return (
      <span
        className={cn('inline-flex items-center justify-center text-[var(--text-muted)] shrink-0', className)}
        style={{ width: size, height: size }}
        title={name}
        aria-label={name}
      >
        <Sparkles style={{ width: Math.max(12, Math.round(size * 0.7)), height: Math.max(12, Math.round(size * 0.7)) }} />
      </span>
    );
  }
  return (
    <img
      src={url}
      alt={name}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailedUrl(url)}
      className={cn('pixelated object-contain shrink-0', className)}
      style={{ width: size, height: size }}
    />
  );
};

export const SplitBadge: React.FC<{ split: number }> = ({ split }) => {
  if (split === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30">
        <Sword className="w-3 h-3" /> Phys
      </span>
    );
  }
  if (split === 1) {
    return (
      <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
        <Zap className="w-3 h-3" /> Spec
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-500/30">
      <Shield className="w-3 h-3" /> Stat
    </span>
  );
};

export const StatBar: React.FC<{ label: string; value: number; max?: number; ev?: number }> = ({
  label,
  value,
  max = 255,
  ev,
}) => {
  const pct = Math.min(100, Math.round((value / max) * 100));
  const color = getStatTotalColor(value);
  const showEv = ev != null && ev > 0;
  return (
    <div className={cn('grid items-center gap-2 text-xs', showEv ? 'grid-cols-[44px_38px_1fr_44px]' : 'grid-cols-[44px_38px_1fr]')}>
      <span className="font-semibold uppercase text-[var(--text-muted)] tracking-wider">{label}</span>
      <span className="font-mono-num font-bold text-right text-[var(--text-primary)]">{value}</span>
      <div className="h-2 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      {showEv && (
        <span className="font-mono-num text-[10px] font-semibold text-amber-600 dark:text-amber-400 text-right">
          +{ev} EV
        </span>
      )}
    </div>
  );
};

export const ModePill: React.FC<{ mode: GameMode }> = ({ mode }) => {
  const styles: Record<GameMode, string> = {
    easy: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    default: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    restricted: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
    hardcore: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30',
  };
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize', styles[mode])}>
      {mode}
    </span>
  );
};

export const SpoilerGate: React.FC<{
  id: string;
  label?: string;
  hidden: boolean;
  compact?: boolean;
  onReveal: () => void;
  children: React.ReactNode;
}> = ({ label = 'Late-Game / Postgame Spoiler', hidden, compact = false, onReveal, children }) => {
  const blurRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = blurRef.current;
    if (!el) return;
    if (hidden) el.setAttribute('inert', '');
    else el.removeAttribute('inert');
  }, [hidden]);

  if (!hidden) return <>{children}</>;
  return (
    <div className="relative rounded-xl overflow-hidden">
      <div ref={blurRef} className="spoiler-blur select-none" aria-hidden="true">
        {children}
      </div>
      <div
        className={cn(
          'absolute inset-0 flex bg-[var(--bg-surface)]/80 backdrop-blur-sm text-center',
          compact
            ? 'flex-row items-center justify-between gap-2 px-3 py-2'
            : 'flex-col items-center justify-start pt-10 sm:pt-12 gap-2 p-4',
        )}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 truncate">
          <EyeOff className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{label}</span>
        </div>
        <button
          type="button"
          onClick={onReveal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white transition cursor-pointer shrink-0"
        >
          <Eye className="w-3.5 h-3.5" />
          Reveal
        </button>
      </div>
    </div>
  );
};

export const RestrictedBadge: React.FC<{ text?: string; kind?: 'banned' | 'changed' }> = ({
  text,
  kind = 'banned',
}) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide border',
      kind === 'banned'
        ? 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30'
        : 'bg-amber-500/15 text-amber-800 dark:text-amber-400 border-amber-500/35',
    )}
  >
    <AlertTriangle className="w-2.5 h-2.5" />
    {text || (kind === 'banned' ? 'Banned (HC/Res)' : 'Changed (HC/Res)')}
  </span>
);
