import type { AtlasDataset, BossBattle, GameMode, LevelCap, PokemonType, SpeciesEntry } from '../types';

const BASE = import.meta.env.BASE_URL;

export function getPokemonSpriteUrl(species?: SpeciesEntry | null): string | null {
  if (!species || species.spriteId == null) return null;
  return `${BASE}sprites/${species.spriteId}.png`;
}

export function getPokemonSpriteById(spriteId?: number | null): string | null {
  if (spriteId == null) return null;
  return `${BASE}sprites/${spriteId}.png`;
}

const ITEM_SLUG_MAP: Record<string, string> = {
  'ability-pill': 'ability-capsule',
  'leek-stick': 'leek',
  'heavy-duty-boots': 'heavy-duty-boots',
  'heavyd-boots': 'heavy-duty-boots',
  'weakness-pol': 'weakness-policy',
  'terrain-exten': 'terrain-extender',
  'terrain-extend': 'terrain-extender',
};

export function getItemSpriteUrl(itemName: string): string | null {
  if (!itemName) return null;
  let cleaned = itemName
    .toLowerCase()
    .replace(/\[.*?\]/g, '')
    .replace(/\(.*?\)/g, '')
    .trim()
    .replace(/[’'.]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
  if (!cleaned || cleaned === 'no-item' || cleaned === 'none') return null;
  if (ITEM_SLUG_MAP[cleaned]) cleaned = ITEM_SLUG_MAP[cleaned];
  if (cleaned.endsWith('ium') && !cleaned.endsWith('ium-z')) {
    cleaned = `${cleaned}-z`;
  }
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

export function formatMovePower(power: number): string {
  if (power <= 0) return '—';
  if (power === 1) return 'Var';
  return String(power);
}

export function formatPriority(priority: number): string {
  if (priority > 0) return `+${priority}`;
  return String(priority);
}

export function formatBossLevel(level: string): string {
  const low = level.toLowerCase();
  if (low.includes('lv') || low.includes('level') || low.includes('high')) return level;
  return `Lv. ${level}`;
}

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

const EV_LABEL_MAP: Record<string, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};

const SHOWDOWN_MOVE_NAMES: Record<string, string> = {
  'Drain Kiss': 'Draining Kiss',
  'Disarm Cry': 'Disarming Voice',
  'Soupercell Slam': 'Supercell Slam',
};

export function bossToShowdownPaste(boss: BossBattle, data?: AtlasDataset | null): string {
  return boss.team
    .map((mon) => {
      const spName = (data && mon.speciesId != null ? data.speciesById[mon.speciesId]?.key : undefined) || mon.speciesName;
      const head = mon.item ? `${spName} @ ${mon.item}` : spName;
      const lines = [head];
      const abName =
        (data && mon.abilityId != null ? data.abilitiesById[mon.abilityId]?.name : undefined) ||
        mon.ability.split('/')[0].replace(/\s*\([^)]*\)\s*/g, '').trim();
      if (abName) lines.push(`Ability: ${abName}`);
      if (/^\d+$/.test(mon.level.trim())) {
        lines.push(`Level: ${mon.level.trim()}`);
      } else if (boss.levelCap) {
        lines.push(`Level: ${boss.levelCap}`);
      }
      const evParts = Object.entries(mon.evs)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `${v} ${EV_LABEL_MAP[k.toLowerCase()] || k.toUpperCase()}`);
      if (evParts.length) lines.push(`EVs: ${evParts.join(' / ')}`);
      if (mon.nature) lines.push(`${mon.nature} Nature`);
      mon.moves.forEach((rawMv, idx) => {
        const mid = mon.moveIds[idx];
        const canonical = mid != null && data?.movesById[mid] ? data.movesById[mid].name : rawMv;
        lines.push(`- ${SHOWDOWN_MOVE_NAMES[canonical] || canonical}`);
      });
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
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesDexQuery(dexId: number, query: string): boolean {
  const cleaned = query.trim().replace(/^#/, '').replace(/^0+/, '');
  return Boolean(cleaned) && /^\d+$/.test(cleaned) && String(dexId) === cleaned;
}

export function matchesLocation(text: string, locationName: string): boolean {
  const escaped = locationName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i').test(text)) {
    return true;
  }
  if (locationName.includes(' — ')) {
    const parent = locationName.split(' — ')[0].trim();
    if (parent.length >= 4) {
      const pe = parent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|[^a-zA-Z0-9])${pe}([^a-zA-Z0-9]|$)`, 'i').test(text);
    }
  }
  return false;
}

export function detectItemTab(itemName: string): 'tms' | 'mega' | 'z' | 'overworld' {
  const low = itemName.toLowerCase();
  if (/^(tm|hm)\s*\d+/i.test(low)) return 'tms';
  if (/(ite(\s+[xy])?|blue orb|red orb)$/i.test(low) && !low.includes('white') && !low.includes('eviolite')) return 'mega';
  if (/ium(\s*z)?$/i.test(low)) return 'z';
  return 'overworld';
}
