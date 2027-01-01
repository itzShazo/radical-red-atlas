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

export const POSTGAME_START_ORDER = 100;

const LOCATION_ORDER: [string, number][] = [
  // === MAIN GAME (Early Kanto) ===
  ['pallet town', 1],
  ['route 1', 2],
  ['viridian city', 3],
  ['viridian city\'s gym', 89], // Giovanni Gym (late game)
  ['route 21a', 4], // Lv.4-6 early grass/water south of Pallet Town
  ['route 22', 5],
  ['route 2', 6],
  ['viridian forest', 7],
  ['forest expansion', 8],
  ['viridian forest expansion', 8],
  ['pewter city', 9],
  ['pewter museum', 10],
  ['route 3', 11],
  ['mt. moon', 12],
  ['mt moon 1f', 12],
  ['mt moon b1f', 13],
  ['mt moon b2f', 14],
  ['route 4\'s pokemon center', 15],
  ['route 4', 16],
  ['cerulean city\'s gym', 17],
  ['cerulean city', 18],
  ['route 24', 19],
  ['route 25', 20],
  ['route 5\'s pokemon daycare', 21],
  ['route 5 underground path', 22],
  ['route 5', 23],
  ['route 6', 24],
  ['vermilion city (fan club)', 25],
  ['vermilion city', 26],
  ['vermillion city', 26],
  ['s.s. anne', 27],
  ['diglett cave b1f', 29],
  ['diglett cave', 28],
  ['route 11\'s gate upstairs', 31],
  ['route 11', 30],

  // === MID GAME (East / Central Kanto) ===
  ['route 9', 32],
  ['route 10', 33],
  ['rock tunnel 1f', 34],
  ['rock tunnel b1f', 35],
  ['rock tunnel', 34],
  ['lavender town', 36],
  ['pkmn tower 3&5f', 37],
  ['pkmn tower 4f', 38],
  ['pkmn tower 6f', 39],
  ['pkmn tower 7f', 40],
  ['pokémon tower top', 41],
  ['route 8', 42],
  ['route 7', 43],
  ['celadon city\'s mansion', 44],
  ['celadon city mansion', 44],
  ['celadon game corner', 45],
  ['celadon city restaurant', 46],
  ['celadon city\'s gym', 47],
  ['celadon city', 48],
  ['route 12 and route 16', 49],
  ['route 16', 50],
  ['route 17', 51],
  ['route 18\'s gate upstairs', 53],
  ['route 18', 52],
  ['saffron city\'s dojo', 55],
  ['saffron city', 54],
  ['silph co. 7f', 57],
  ['silph co', 56],
  ['route 12', 58],
  ['route 13', 59],
  ['route 14', 60],
  ['route 15', 61],
  ['fuchsia city', 62],
  ['safari zone — center', 63],
  ['safari zone center', 63],
  ['safari zone — east', 64],
  ['safari zone — north', 65],
  ['safari zone north', 65],
  ['safari zone — west', 66],
  ['safari zone west', 66],
  ['safari zone — far-west', 67],
  ['safari zone far-western', 67],
  ['safari zone', 68],

  // === LATE MAIN GAME (Surf / Power Plant / Cinnabar / Cerulean Cave / Victory Road) ===
  ['power plant', 69],
  ['route 19', 70],
  ['route 20', 71],
  ['seafoam 1f', 72],
  ['seafoam islands 1f', 72],
  ['seafoam b1f', 73],
  ['seafoam islands b1f', 73],
  ['seafoam b2f', 74],
  ['seafoam b3f-b4f', 75],
  ['seafoam b3f', 75],
  ['seafoam b4f', 76],
  ['seafoam islands b4f', 76],
  ['seafoam islands', 72],
  ['cinnabar island lab', 78],
  ['cinnabar island', 77],
  ['mansion 1f', 79],
  ['pokémon mansion 1f', 79],
  ['mansion 2f', 80],
  ['mansion 3f', 81],
  ['mansion b1f', 82],
  ['mansion 4f', 83],
  ['gouging\'s room', 84],
  ['pokemon mansion', 79],
  ['route 21b', 85],
  ['route 21', 85],
  ['cerulean cave 1f', 86],
  ['cerulean cave 2f at night or b1f', 88],
  ['cerulean cave 2f', 87],
  ['cerulean cave b1f', 88],
  ['cerulean cave all floors', 89],
  ['cerulean cave', 86],
  ['route 23', 90],
  ['victory road 1f', 91],
  ['victory road 2f', 92],
  ['victory road 3f', 93],
  ['victory road', 91],
  ['indigo plateau', 94],

  // === POSTGAME ONLY (Sevii Islands, Lv.83-85 Secret Areas, Rematches & Roamers) ===
  ['one island pokemon center', 101],
  ['one island pokémon center', 101],
  ['one island mt', 105],
  ['one island', 100],
  ['treasure beach', 102],
  ['kindle road', 103],
  ['mt. ember exterior', 104],
  ['mt. ember 1f', 105],
  ['mt. ember top', 106],
  ['mt. ember', 104],
  ['two island', 107],
  ['cape brink', 108],
  ['three island berry forest', 112],
  ['three island', 109],
  ['bond bridge', 110],
  ['berry forest', 111],
  ['pkmn tower 8f', 113],
  ['pkmn tower 9f', 114],
  ['rock tunnel (secret)', 115],
  ['rock tunnel secret room', 116],
  ['seafoam islands secret room', 117],
  ['cinnabar mansion secret area', 118],
  ['mt', 119],
  ['roams in kanto', 120],
  ['gift by erika', 121],

  // === SPECIAL / MISC / FORM CHANGES ===
  ['pokémon center (red nurse)', 140],
  ['see mystery gifts', 141],
  ['evolution / form change', 142],
  ['make giratina hold', 143],
  ['make ogerpon hold', 144],
  ['change greninja', 145],
  ['hatch an egg', 146],
  ['unavailable', 199],
];

export function getLocationOrderIndex(name: string): number {
  const low = name.toLowerCase().trim();
  let bestIdx = 150;
  let bestLen = -1;
  for (const [prefix, order] of LOCATION_ORDER) {
    if (low === prefix) return order;
    if (
      low.startsWith(prefix) &&
      (low.length === prefix.length || /[\s'—\-.,(0-9b]/.test(low[prefix.length]) || prefix.endsWith(' ')) &&
      prefix.length > bestLen
    ) {
      if (/\d$/.test(prefix) && /^\d/.test(low.slice(prefix.length))) continue;
      bestLen = prefix.length;
      bestIdx = order;
    }
  }
  return bestIdx;
}

export function isPostgameLocation(name: string): boolean {
  const idx = getLocationOrderIndex(name);
  return idx >= POSTGAME_START_ORDER && idx < 140;
}

export function isSpecialMiscLocation(name: string): boolean {
  return getLocationOrderIndex(name) >= 140;
}

export function compareLocations(a: string, b: string): number {
  const ia = getLocationOrderIndex(a);
  const ib = getLocationOrderIndex(b);
  if (ia !== ib) return ia - ib;
  return a.localeCompare(b);
}

function getRegionalBucket(sp: SpeciesEntry): string {
  const f = (sp.form || '').toLowerCase();
  const k = (sp.key || '').toLowerCase();
  if (sp.isSevii || f.includes('sevii') || k.includes('sevii')) return 'sevii';
  if (f.includes('alola') || k.includes('-alola')) return 'alola';
  if (f.includes('galar') || k.includes('-galar')) return 'galar';
  if (f.includes('hisui') || k.includes('-hisui')) return 'hisui';
  if (f.includes('paldea') || k.includes('-paldea')) return 'paldea';
  return 'base';
}

function getFormSignature(sp: SpeciesEntry): string {
  const abs = sp.abilities.map((a) => `${a.id}:${a.name || ''}`).join(',');
  return `${sp.stats.join(',')}|${sp.types.join(',')}|${abs}`;
}

export function getFormsForSpecies(
  sp: SpeciesEntry | undefined,
  data: AtlasDataset,
): { base?: SpeciesEntry; megas: SpeciesEntry[]; altForms: SpeciesEntry[] } {
  if (!sp) return { base: undefined, megas: [], altForms: [] };

  const bucket = getRegionalBucket(sp);
  const nonMegaBase = sp.isMega && sp.preEvoId != null ? data.speciesById[sp.preEvoId] || sp : sp;
  const effectiveBucket = sp.isMega ? getRegionalBucket(nonMegaBase) : bucket;

  // All non-mega siblings sharing the same dexId and regional bucket
  const siblings = data.species
    .filter((s) => s.dexId === nonMegaBase.dexId && !s.isMega && getRegionalBucket(s) === effectiveBucket)
    .sort((a, b) => a.id - b.id);

  // Choose base form: prefer unformed entry (or 'Shield' / 'Meteor' / lowest id)
  const base =
    siblings.find((s) => !s.form) ||
    siblings.find((s) => s.id === nonMegaBase.id) ||
    nonMegaBase;

  // Collect Mega / Primal forms tied to this base
  const megaIds = new Set<number>();
  for (const evo of base.evolutions) {
    const target = data.speciesById[evo.targetId];
    if (target?.isMega) megaIds.add(target.id);
  }
  for (const s of data.species) {
    if (s.isMega && s.preEvoId === base.id) megaIds.add(s.id);
  }
  const megas = Array.from(megaIds)
    .map((id) => data.speciesById[id])
    .filter((s): s is SpeciesEntry => Boolean(s));

  // Collect mechanically distinct non-mega alternate forms (skip purely cosmetic duplicates)
  const baseSig = getFormSignature(base);
  const seenSigs = new Set<string>([baseSig]);
  const altForms: SpeciesEntry[] = [];
  for (const s of siblings) {
    if (s.id === base.id) continue;
    const sig = getFormSignature(s);
    if (seenSigs.has(sig)) continue;
    seenSigs.add(sig);
    altForms.push(s);
  }

  return { base, megas, altForms };
}

export function getMegaFormsForSpecies(
  sp: SpeciesEntry | undefined,
  data: AtlasDataset,
): { base?: SpeciesEntry; megas: SpeciesEntry[] } {
  const { base, megas } = getFormsForSpecies(sp, data);
  return { base, megas };
}


