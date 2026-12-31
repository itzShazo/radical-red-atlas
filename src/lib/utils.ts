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

const LOCATION_ORDER: [string, number][] = [
  ['pallet town', 1],
  ['route 1', 2],
  ['viridian city', 3],
  ['route 22', 4],
  ['route 2', 5],
  ['viridian forest', 6],
  ['forest expansion', 7],
  ['pewter city', 8],
  ['pewter museum', 9],
  ['route 3', 10],
  ['mt. moon', 11],
  ['mt moon', 11],
  ['route 4', 12],
  ['cerulean city', 13],
  ['route 24', 14],
  ['route 25', 15],
  ['route 5', 16],
  ['route 6', 17],
  ['vermilion city', 18],
  ['vermillion city', 18],
  ['s.s. anne', 19],
  ['diglett cave', 20],
  ['route 11', 21],
  ['route 9', 22],
  ['route 10', 23],
  ['rock tunnel', 24],
  ['power plant', 25],
  ['lavender town', 26],
  ['pkmn tower', 27],
  ['pokémon tower', 27],
  ['route 8', 28],
  ['route 7', 29],
  ['celadon city', 30],
  ['celadon game corner', 31],
  ['route 16', 32],
  ['route 17', 33],
  ['route 18', 34],
  ['route 12', 35],
  ['route 13', 36],
  ['route 14', 37],
  ['route 15', 38],
  ['saffron city', 39],
  ['silph co', 40],
  ['fuchsia city', 41],
  ['safari zone — center', 42],
  ['safari zone center', 42],
  ['safari zone — east', 43],
  ['safari zone — north', 44],
  ['safari zone north', 44],
  ['safari zone — west', 45],
  ['safari zone west', 45],
  ['safari zone — far-west', 46],
  ['safari zone far-western', 46],
  ['safari zone', 47],
  ['route 19', 48],
  ['route 20', 49],
  ['seafoam', 50],
  ['cinnabar island', 51],
  ['cinnabar mansion', 52],
  ['mansion', 52],
  ['pokémon mansion', 52],
  ['pokemon mansion', 52],
  ['route 21a', 53],
  ['route 21b', 54],
  ['route 21', 55],
  ['victory road', 56],
  ['route 23', 57],
  ['indigo plateau', 58],
  ['cerulean cave', 59],
  ['one island', 60],
  ['treasure beach', 61],
  ['kindle road', 62],
  ['mt. ember', 63],
  ['two island', 64],
  ['cape brink', 65],
  ['three island', 66],
  ['bond bridge', 67],
  ['berry forest', 68],
  ['gouging', 69],
  ['roams in kanto', 70],
  ['pokémon center (red nurse)', 80],
  ['see mystery gifts', 81],
  ['evolution / form change', 90],
];

export function getLocationOrderIndex(name: string): number {
  const low = name.toLowerCase().trim();
  // Sort longest prefix check safely so "route 10" beats "route 1"
  let bestIdx = 999;
  let bestLen = -1;
  for (const [prefix, order] of LOCATION_ORDER) {
    if (low === prefix) return order;
    if (
      low.startsWith(prefix) &&
      (low.length === prefix.length || /[\s'—\-.,(0-9b]/.test(low[prefix.length]) || prefix.endsWith(' ')) &&
      prefix.length > bestLen
    ) {
      // Avoid matching "route 1" to "route 10"
      if (/\d$/.test(prefix) && /^\d/.test(low.slice(prefix.length))) continue;
      bestLen = prefix.length;
      bestIdx = order;
    }
  }
  return bestIdx;
}

export function compareLocations(a: string, b: string): number {
  const ia = getLocationOrderIndex(a);
  const ib = getLocationOrderIndex(b);
  if (ia !== ib) return ia - ib;
  return a.localeCompare(b);
}

