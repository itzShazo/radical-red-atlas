import type { BossBattle, GameMode, LevelCap, PokemonType, SpeciesEntry } from '../types';

const BASE = import.meta.env.BASE_URL;

export function getPokemonSpriteUrl(species?: SpeciesEntry | null): string | null {
  if (!species || species.spriteId == null) return null;
  return `${BASE}sprites/${species.spriteId}.png`;
}

export function getPokemonSpriteById(spriteId?: number | null): string | null {
  if (spriteId == null) return null;
  return `${BASE}sprites/${spriteId}.png`;
}

export function getItemSpriteUrl(itemName: string): string | null {
  if (!itemName) return null;
  const cleaned = itemName
    .toLowerCase()
    .replace(/\[.*?\]/g, '')
    .trim()
    .replace(/[’']/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
  if (!cleaned || cleaned === 'no-item' || cleaned === 'none') return null;
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/${cleaned}.png`;
}

export function formatDexNum(dexId: number): string {
  return `#${String(dexId).padStart(3, '0')}`;
}

export function getStatTotalColor(value: number): string {
  if (value >= 130) return '#22c55e';
  if (value >= 100) return '#84cc16';
  if (value >= 80) return '#eab308';
  if (value >= 60) return '#f97316';
  return '#ef4444';
}

export function getLevelCapForMode(cap: LevelCap, mode: GameMode): number {
  if (mode === 'easy') return cap.easyCap;
  if (mode === 'hardcore') return cap.hardcoreCap;
  return cap.defaultCap;
}

export function getModeLabel(mode: GameMode): string {
  switch (mode) {
    case 'easy':
      return 'Easy';
    case 'default':
      return 'Default';
    case 'restricted':
      return 'Restricted';
    case 'hardcore':
      return 'Hardcore';
  }
}

export function getSplitLabel(split: number): 'Physical' | 'Special' | 'Status' {
  if (split === 0) return 'Physical';
  if (split === 1) return 'Special';
  return 'Status';
}

/**
 * Computes defensive type multipliers for a defender with the given type IDs
 * using the Radical Red matchup matrix from data.js:
 * In data.js matchup[defId]: 0 = 1x, 1 = 0x (immune), 5 = 0.5x, 20 = 2x
 */
export function computeTypeDefenses(
  defenderTypeIds: number[],
  types: PokemonType[],
): { type: PokemonType; mult: number }[] {
  return types.map((atkType) => {
    let mult = 1;
    for (const defId of defenderTypeIds) {
      const code = atkType.matchup[defId];
      if (code === 1) mult *= 0;
      else if (code === 5) mult *= 0.5;
      else if (code === 20) mult *= 2;
    }
    return { type: atkType, mult };
  });
}

export function bossToShowdownPaste(boss: BossBattle): string {
  return boss.team
    .map((mon) => {
      const head = mon.item ? `${mon.speciesName} @ ${mon.item}` : mon.speciesName;
      const lines = [head];
      if (mon.ability) lines.push(`Ability: ${mon.ability.split('/')[0].trim()}`);
      if (mon.level) lines.push(`Level: ${mon.level}`);
      const evParts = Object.entries(mon.evs)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `${v} ${k.toUpperCase()}`);
      if (evParts.length) lines.push(`EVs: ${evParts.join(' / ')}`);
      if (mon.nature) lines.push(`${mon.nature} Nature`);
      for (const mv of mon.moves) lines.push(`- ${mv}`);
      return lines.join('\n');
    })
    .join('\n\n');
}

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function slugRoute(s: string): string {
  return encodeURIComponent(s);
}

export function unslugRoute(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/é/g, 'e')
    .trim();
}

export function matchesLocation(text: string, locationName: string): boolean {
  const escaped = locationName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i').test(text);
}
