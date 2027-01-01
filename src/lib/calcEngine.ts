import {
  ABILITIES,
  Generations,
  MOVES,
  Move,
  Pokemon,
  SPECIES,
  calcStat,
  calculate,
  Field,
  Side,
  type StatID,
} from '@smogon/calc';
import type { AtlasDataset, BossPokemon, CalcMonSet, CalcStats, MoveEntry, SpeciesEntry } from '../types';
import { DEFAULT_EVS, DEFAULT_IVS, NATURES, resolveMoveByName, resolveSpeciesByName } from './pokepaste';
import { normalizeText } from './utils';

const GEN9 = Generations.get(9);
const NATURES_MAP: Record<string, string> = Object.fromEntries(NATURES.map((n) => [n.toLowerCase(), n]));
const COUNTER_MOVES = new Set(['mirror coat', 'counter', 'metal burst', 'comeuppance', 'bide']);

export interface FieldState {
  gameType?: 'Singles' | 'Doubles';
  weather: '' | 'Sun' | 'Rain' | 'Sand' | 'Snow';
  terrain: '' | 'Electric' | 'Grassy' | 'Misty' | 'Psychic';
  isTrickRoom: boolean;
  isGravity: boolean;
  playerReflect: boolean;
  playerLightScreen: boolean;
  playerAuroraVeil: boolean;
  playerTailwind: boolean;
  playerSR: boolean;
  playerSpikes: 0 | 1 | 2 | 3;
  playerTSpikes: 0 | 1 | 2;
  playerWebs: boolean;
  playerFriendGuard?: boolean;
  playerHelpingHand?: boolean;
  bossReflect: boolean;
  bossLightScreen: boolean;
  bossAuroraVeil: boolean;
  bossTailwind: boolean;
  bossSR: boolean;
  bossSpikes: 0 | 1 | 2 | 3;
  bossTSpikes: 0 | 1 | 2;
  bossWebs: boolean;
  bossFriendGuard?: boolean;
  bossHelpingHand?: boolean;
  bossIsLastMon: boolean;
  isTurnOne: boolean;
  playerLastMoveWasStatus: boolean;
  bossProtectedLastTurn: boolean;
}

export const DEFAULT_FIELD: FieldState = {
  gameType: 'Singles',
  weather: '',
  terrain: '',
  isTrickRoom: false,
  isGravity: false,
  playerReflect: false,
  playerLightScreen: false,
  playerAuroraVeil: false,
  playerTailwind: false,
  playerSR: false,
  playerSpikes: 0,
  playerTSpikes: 0,
  playerWebs: false,
  playerFriendGuard: false,
  playerHelpingHand: false,
  bossReflect: false,
  bossLightScreen: false,
  bossAuroraVeil: false,
  bossTailwind: false,
  bossSR: false,
  bossSpikes: 0,
  bossTSpikes: 0,
  bossWebs: false,
  bossFriendGuard: false,
  bossHelpingHand: false,
  bossIsLastMon: false,
  isTurnOne: true,
  playerLastMoveWasStatus: false,
  bossProtectedLastTurn: false,
};

export interface MoveCalcResult {
  moveName: string;
  moveId?: number;
  moveEntry?: MoveEntry;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  power: number;
  accuracy: number;
  priority: number;
  rolls: number[];
  minDmg: number;
  maxDmg: number;
  minPct: number;
  maxPct: number;
  defenderMaxHp: number;
  defenderCurHp: number;
  /** Exact RR 4.1 AI damage check: floor(maxRoll * 93 / 100), capped at defender current HP */
  aiDmg: number;
  aiPct: number;
  aiSeesKO: boolean;
  realCanOHKO: boolean;
  guaranteedOHKO: boolean;
  /** True when max roll KOs, but AI's 93% check falls short! */
  highRollBlindSpot: boolean;
  /** True when AI 93% check is strictly >= 1/2 defender HP (2HKO) */
  is2HKO: boolean;
  is3HKO: boolean;
  effectiveness: number;
  koText: string;
  desc: string;
  isImmune: boolean;
  immunityReason?: string;
  isSpread?: boolean;
  hitsAlly?: boolean;
}

// Lowercase lookup maps for @smogon/calc
const SMOGON_SPECIES_MAP = new Map<string, string>();
for (const k of Object.keys(SPECIES[9])) {
  SMOGON_SPECIES_MAP.set(normalizeText(k), k);
}

const SMOGON_MOVE_MAP = new Map<string, string>();
for (const k of Object.keys(MOVES[9])) {
  SMOGON_MOVE_MAP.set(normalizeText(k), k);
}

const SMOGON_ABILITY_MAP = new Map<string, string>();
for (const a of ABILITIES[9]) {
  SMOGON_ABILITY_MAP.set(normalizeText(a), a);
}

const ABILITY_ALIASES: Record<string, string> = {
  'swords of ruin': 'Sword of Ruin',
  'valiant shield': 'Dauntless Shield',
  'as one glastrier': 'As One (Glastrier)',
  'as one spectrier': 'As One (Spectrier)',
  'blazing soul': 'Gale Wings',
  'fatal precision': 'Compound Eyes',
  'blubber defense': 'Multiscale',
  'tera shell': 'Multiscale',
  'quill rush': 'Bull Rush',
  'cash splash': 'Water Bubble',
  'frozen mist': 'Shield Dust',
};

const MOVE_TO_SMOGON: Record<string, string> = {
  'drain kiss': 'Draining Kiss',
  'disarm cry': 'Disarming Voice',
  'soupercell slam': 'Supercell Slam',
  'chistrike': 'Drain Punch',
  'aqua fang': 'Waterfall',
  'leech fang': 'Leech Life',
  'bouncy bubble': 'Bouncy Bubble',
  'freezy frost': 'Freezy Frost',
  'sappy seed': 'Sappy Seed',
  'draco barrage': 'Draco Meteor',
  'metal bash': 'Iron Head',
  'fireball': 'Flamethrower',
  'hydrosnipe': 'Hydro Pump',
  'sandblast': 'Earth Power',
  'foamburst': 'Scald',
  'inferno parade': 'Infernal Parade',
};

const TYPE_IMMUNITY_ABILITIES: Record<string, { type: string; label: string }> = {
  'flash fire': { type: 'Fire', label: 'Flash Fire' },
  'well baked body': { type: 'Fire', label: 'Well-Baked Body' },
  'volt absorb': { type: 'Electric', label: 'Volt Absorb' },
  'lightning rod': { type: 'Electric', label: 'Lightning Rod' },
  'motor drive': { type: 'Electric', label: 'Motor Drive' },
  'water absorb': { type: 'Water', label: 'Water Absorb' },
  'storm drain': { type: 'Water', label: 'Storm Drain' },
  'dry skin': { type: 'Water', label: 'Dry Skin' },
  'sap sipper': { type: 'Grass', label: 'Sap Sipper' },
  'levitate': { type: 'Ground', label: 'Levitate' },
  'earth eater': { type: 'Ground', label: 'Earth Eater' },
  'mountaineer': { type: 'Rock', label: 'Mountaineer' },
};

const WIND_MOVES = new Set([
  'air cutter', 'aeroblast', 'bleakwind storm', 'blizzard', 'fairy wind', 'gust',
  'heat wave', 'hurricane', 'icy wind', 'ominous wind', 'petal blizzard', 'razor wind',
  'sandsear storm', 'sandstorm', 'silver wind', 'springtide storm', 'tailwind',
  'twister', 'whirlwind', 'wildbolt storm',
]);

const CUSTOM_BITE_MOVES = new Set(['aqua fang', 'leech fang']);

const SOUND_MOVES = new Set([
  'boomburst', 'hyper voice', 'bug buzz', 'disarm cry', 'disarming voice', 'echoed voice',
  'snarl', 'torch song', 'alluring voice', 'psychic noise', 'overdrive', 'clanging scales',
  'sparkling aria', 'round', 'uproar', 'chatter', 'relic song', 'snore', 'roar', 'whirlwind',
  'sing', 'grass whistle', 'metal sound', 'screech', 'supersonic', 'parting shot', 'perish song',
  'growl', 'noble roar', 'confide', 'drum solo',
]);

const BALL_MOVES = new Set([
  'shadow ball', 'sludge bomb', 'energy ball', 'focus blast', 'aura sphere', 'pyro ball',
  'gyro ball', 'electro ball', 'weather ball', 'ice ball', 'magnet bomb', 'mud bomb',
  'octazooka', 'pollen puff', 'rock blast', 'rock wrecker', 'searing shot', 'seed bomb',
  'acid spray', 'zap cannon', 'bullet seed', 'barrage', 'egg bomb', 'mist ball', 'syrup bomb',
  'fireball', 'beak blast', 'sludge',
]);

const PUNCH_MOVES = new Set([
  'mach punch', 'drain punch', 'fire punch', 'ice punch', 'thunder punch', 'bullet punch',
  'shadow punch', 'sky uppercut', 'mega punch', 'comet punch', 'dizzy punch', 'dynamic punch',
  'focus punch', 'hammer arm', 'ice hammer', 'plasma fists', 'power-up punch', 'rage fist',
  'wicked blow', 'surging strikes', 'meteor mash', 'jet punch', 'headlong rush', 'chistrike',
]);

const KICK_MOVES = new Set([
  'high jump kick', 'jump kick', 'blaze kick', 'low kick', 'low sweep', 'triple axel',
  'triple kick', 'rolling kick', 'double kick', 'mega kick', 'stomp', 'trop kick',
  'thunderous kick', 'axe kick', 'pyro ball',
]);

const PRIORITY_OVERRIDE: Record<string, number> = {
  'fake out': 3,
  'extreme speed': 2,
  'first impression': 2,
  'feint': 2,
  'aqua jet': 1,
  'bullet punch': 1,
  'ice shard': 1,
  'mach punch': 1,
  'quick attack': 1,
  'shadow sneak': 1,
  'sucker punch': 1,
  'vacuum wave': 1,
  'water shuriken': 1,
  'accelerock': 1,
  'grassy glide': 1,
  'jet punch': 1,
  'thunderclap': 1,
  'upper hand': 3,
  'protect': 4,
  'detect': 4,
  'spiky shield': 4,
  'baneful bunker': 4,
  'king\'s shield': 4,
  'silk trap': 4,
  'obstruct': 4,
  'burning bulwark': 4,
  'roar': -6,
  'whirlwind': -6,
  'dragon tail': -6,
  'circle throw': -6,
  'trick room': -7,
  'teleport': -6,
  'counter': -5,
  'mirror coat': -5,
  'focus punch': -3,
  'avalanche': -4,
  'revenge': -4,
  'vital throw': -1,
};

export function isSoundMove(name: string): boolean {
  return SOUND_MOVES.has(name.toLowerCase());
}

export function isBallMove(name: string): boolean {
  return BALL_MOVES.has(name.toLowerCase());
}

export function isPriorityMove(name: string, moveEntry?: MoveEntry, ability?: string, hpPct = 100): number {
  const low = name.toLowerCase();
  if (moveEntry && moveEntry.priority !== 0) {
    return moveEntry.priority > 127 ? moveEntry.priority - 256 : moveEntry.priority;
  }
  if (PRIORITY_OVERRIDE[low] != null) return PRIORITY_OVERRIDE[low];
  const ab = ability?.toLowerCase() || '';
  if (ab === 'prankster' && moveEntry?.split === 2) return 1;
  if (ab === 'gale wings' && moveEntry?.type === 9 && hpPct >= 100) return 1; // Flying
  if (ab === 'blazing soul' && moveEntry?.type === 10 && hpPct >= 100) return 1; // Fire
  if (ab === 'triage' && /drain|giga drain|roost|recover|synthesis|moonlight|morning sun|soft-boiled|slack off|milk drink|shore up|strength sap|horn leech|draining|drain kiss|oblivion wing|parabolic charge/.test(low)) {
    return 3;
  }
  return 0;
}

export function getTypeName(typeId: number, data: AtlasDataset): string {
  return data.typesById[typeId]?.name || 'Normal';
}

export function calcTypeEffectiveness(
  atkTypeName: string,
  defTypeNames: string[],
  data: AtlasDataset,
): number {
  const atk = data.types.find((t) => t.name.toLowerCase() === atkTypeName.toLowerCase());
  if (!atk) return 1;
  let mult = 1;
  for (const dt of defTypeNames) {
    const def = data.types.find((t) => t.name.toLowerCase() === dt.toLowerCase());
    if (!def) continue;
    const code = atk.matchup[def.id];
    if (code === 1) mult *= 0;
    else if (code === 5) mult *= 0.5;
    else if (code === 20) mult *= 2;
  }
  return mult;
}

export function getSpeciesBaseStats(sp?: SpeciesEntry, fallback?: Record<string, number>): CalcStats {
  if (sp) {
    // RR pokedex stats array order is [HP, Atk, Def, Spe, SpA, SpD]
    return {
      hp: sp.stats[0],
      atk: sp.stats[1],
      def: sp.stats[2],
      spe: sp.stats[3],
      spa: sp.stats[4],
      spd: sp.stats[5],
    };
  }
  if (fallback) {
    return {
      hp: fallback.hp || 80,
      atk: fallback.atk || 80,
      def: fallback.def || 80,
      spa: fallback.spa || 80,
      spd: fallback.spd || 80,
      spe: fallback.spe || 80,
    };
  }
  return { hp: 80, atk: 80, def: 80, spa: 80, spd: 80, spe: 80 };
}

export function computeMonStats(
  mon: CalcMonSet,
  data: AtlasDataset,
  minGrind = true,
): CalcStats {
  const sp = mon.speciesId != null ? data.speciesById[mon.speciesId] : resolveSpeciesByName(mon.speciesName, data);
  const bs = getSpeciesBaseStats(sp);
  const evs = minGrind ? DEFAULT_EVS : mon.evs;
  const ivs = minGrind ? DEFAULT_IVS : mon.ivs;
  return {
    hp: calcStat(GEN9, 'hp', bs.hp, ivs.hp, evs.hp, mon.level, mon.nature),
    atk: calcStat(GEN9, 'atk', bs.atk, ivs.atk, evs.atk, mon.level, mon.nature),
    def: calcStat(GEN9, 'def', bs.def, ivs.def, evs.def, mon.level, mon.nature),
    spa: calcStat(GEN9, 'spa', bs.spa, ivs.spa, evs.spa, mon.level, mon.nature),
    spd: calcStat(GEN9, 'spd', bs.spd, ivs.spd, evs.spd, mon.level, mon.nature),
    spe: calcStat(GEN9, 'spe', bs.spe, ivs.spe, evs.spe, mon.level, mon.nature),
  };
}

function getEffectiveStageMultiplier(stage: number): number {
  const s = Math.max(-6, Math.min(6, stage));
  return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
}

export function isWindMove(name: string): boolean {
  return WIND_MOVES.has(name.toLowerCase());
}

export function getEffectiveSpeed(
  mon: CalcMonSet,
  data: AtlasDataset,
  side: { tailwind: boolean; webs: boolean },
  field: FieldState,
  minGrind = true,
  isGrounded = true,
  oppAbility = '',
): number {
  const stats = computeMonStats(mon, data, minGrind);
  let spe = stats.spe;
  const ab = normalizeText(mon.ability || '');
  const oppAb = normalizeText(oppAbility || '');
  const item = normalizeText(mon.item || '');
  let stage = mon.boosts?.spe ?? 0;

  if (side.webs && isGrounded && item !== 'heavy duty boots' && ab !== 'clear body' && ab !== 'white smoke' && ab !== 'full metal body') {
    stage = Math.max(-6, stage - 1);
  }
  spe = Math.floor(spe * getEffectiveStageMultiplier(stage));

  const weatherSuppressed =
    ab === 'cloud nine' ||
    ab === 'air lock' ||
    oppAb === 'cloud nine' ||
    oppAb === 'air lock' ||
    item === 'utility umbrella';

  if (item === 'choice scarf') spe = Math.floor(spe * 1.5);
  if (item === 'iron ball' || item.startsWith('macho brace') || item.startsWith('power ')) spe = Math.floor(spe * 0.5);
  if (mon.status === 'par' && ab !== 'quick feet') spe = Math.floor(spe * 0.5);
  if (ab === 'quick feet' && mon.status) spe = Math.floor(spe * 1.5);
  if (!weatherSuppressed) {
    if (ab === 'swift swim' && field.weather === 'Rain') spe = Math.floor(spe * 2);
    if (ab === 'chlorophyll' && field.weather === 'Sun') spe = Math.floor(spe * 2);
    if (ab === 'sand rush' && field.weather === 'Sand') spe = Math.floor(spe * 2);
    if (ab === 'slush rush' && field.weather === 'Snow') spe = Math.floor(spe * 2);
  }
  if (ab === 'surge surfer' && field.terrain === 'Electric') spe = Math.floor(spe * 2);
  if ((ab === 'bull rush' || ab === 'quill rush') && field.isTurnOne) spe = Math.floor(spe * 1.5);
  if (side.tailwind) spe = Math.floor(spe * 2);

  return Math.max(1, spe);
}

export function isDynamicBossLevel(rawLevel: string): boolean {
  const s = (rawLevel || '').trim();
  return Boolean(s) && !/^(?:lv\.?\s*)?\d+$/i.test(s);
}

export function resolveBossLevel(
  rawLevel: string,
  playerMaxLevel?: number,
  fallbackLevel = 50,
): number {
  const s = (rawLevel || '').trim();
  if (!s) return Math.max(1, Math.min(100, fallbackLevel));

  // Pure numeric or "Lv. 13"
  const fixedMatch = s.match(/^(?:lv\.?\s*)?(\d+)$/i);
  if (fixedMatch) {
    const lv = parseInt(fixedMatch[1], 10);
    return Number.isFinite(lv) && lv >= 1 && lv <= 100 ? lv : fallbackLevel;
  }

  // Dynamic scaling: "Highest Lv", "Highest Lv -2", "Highest Level - 3", "Player Max Level", "Highest Lv +1", etc.
  const dynMatch = s.match(/(?:highest|player\s*max|max)\s*(?:lv\.?|level)?\s*(?:([+-])\s*(\d+))?/i);
  if (dynMatch) {
    const base = playerMaxLevel != null && Number.isFinite(playerMaxLevel) ? playerMaxLevel : fallbackLevel;
    const sign = dynMatch[1] === '-' ? -1 : 1;
    const offset = dynMatch[2] ? parseInt(dynMatch[2], 10) * sign : 0;
    return Math.max(1, Math.min(100, Math.round(base + offset)));
  }

  return Math.max(1, Math.min(100, fallbackLevel));
}

export function bossMonToCalcSet(
  bp: BossPokemon,
  data: AtlasDataset,
  fallbackLevel = 50,
  minGrind = true,
  playerMaxLevel?: number,
): CalcMonSet {
  const sp = bp.speciesId != null ? data.speciesById[bp.speciesId] : resolveSpeciesByName(bp.speciesName, data);
  const level = resolveBossLevel(bp.level, playerMaxLevel, fallbackLevel);
  const cleanNature = bp.nature?.split('/')[0]?.trim() || 'Serious';
  const rawPrimaryAb = bp.ability?.split('/')[0]?.replace(/\s*\([^)]*\)\s*/g, '').trim() || '';
  const abEntry = bp.abilityId != null ? data.abilitiesById[bp.abilityId] : undefined;
  const rawMatchesAlias = Boolean(
    abEntry &&
    rawPrimaryAb &&
    (normalizeText(abEntry.name) === normalizeText(rawPrimaryAb) ||
      (abEntry.aliases || []).some((al) => normalizeText(al) === normalizeText(rawPrimaryAb))),
  );
  const cleanAbility = (rawMatchesAlias ? rawPrimaryAb : abEntry?.name) || rawPrimaryAb || '';

  const evs: CalcStats = { ...DEFAULT_EVS };
  if (!minGrind && bp.evs) {
    for (const [k, v] of Object.entries(bp.evs)) {
      const lk = k.toLowerCase() as keyof CalcStats;
      if (lk in evs && typeof v === 'number') evs[lk] = v;
    }
  }

  const ivs: CalcStats = { ...DEFAULT_IVS };
  // Detect 0 Spe IV on Trick Room/Gyro Ball sets when speedStat matches 0 IV closely
  if (sp && bp.speedStat && /^\d+$/.test(bp.speedStat)) {
    const reported = parseInt(bp.speedStat, 10);
    const spe31 = calcStat(GEN9, 'spe', sp.stats[3], 31, evs.spe, level, cleanNature);
    const spe0 = calcStat(GEN9, 'spe', sp.stats[3], 0, evs.spe, level, cleanNature);
    if (Math.abs(reported - spe0) < Math.abs(reported - spe31)) {
      ivs.spe = 0;
    }
  }

  const moves = bp.moves.map((raw, i) => {
    const mid = bp.moveIds[i];
    if (mid != null && data.movesById[mid]) return data.movesById[mid].name;
    return raw;
  });

  return {
    id: `boss-${bp.speciesName}-${level}`,
    speciesName: sp?.displayName || bp.speciesName,
    speciesId: sp?.id,
    level,
    nature: cleanNature,
    ability: cleanAbility,
    item: bp.item || '',
    moves,
    ivs,
    evs,
    boosts: {},
    status: '',
    curHpPct: 100,
    source: 'manual',
  };
}

function buildSmogonPokemon(mon: CalcMonSet, data: AtlasDataset, minGrind: boolean): { pokemon: Pokemon; types: string[]; customAbility: string } {
  const sp = mon.speciesId != null ? data.speciesById[mon.speciesId] : resolveSpeciesByName(mon.speciesName, data);
  const rrTypes = sp ? sp.types.map((tid) => getTypeName(tid, data)) : ['Normal'];

  let smogonName = 'Mew';
  if (sp) {
    const c1 = SMOGON_SPECIES_MAP.get(normalizeText(sp.key));
    const c2 = SMOGON_SPECIES_MAP.get(normalizeText(sp.displayName));
    const c3 = SMOGON_SPECIES_MAP.get(normalizeText(sp.name));
    smogonName = c1 || c2 || c3 || 'Mew';
  } else {
    smogonName = SMOGON_SPECIES_MAP.get(normalizeText(mon.speciesName)) || 'Mew';
  }

  const normAb = normalizeText(mon.ability || '');
  const smogonAb =
    SMOGON_ABILITY_MAP.get(normAb) ||
    ABILITY_ALIASES[normAb] ||
    undefined;

  const evs = minGrind ? DEFAULT_EVS : mon.evs;
  const ivs = minGrind ? DEFAULT_IVS : mon.ivs;

  const itemNorm = normalizeText(mon.item || '');
  const safeItem = itemNorm && itemNorm !== 'none' && itemNorm !== 'no item' ? mon.item : undefined;

  const validNature =
    mon.nature && Object.prototype.hasOwnProperty.call(NATURES_MAP, mon.nature.toLowerCase())
      ? NATURES_MAP[mon.nature.toLowerCase()]
      : 'Serious';

  const p = new Pokemon(GEN9, smogonName, {
    level: mon.level,
    nature: validNature,
    ability: smogonAb,
    item: safeItem,
    evs,
    ivs,
    boosts: {
      atk: mon.boosts?.atk ?? 0,
      def: mon.boosts?.def ?? 0,
      spa: mon.boosts?.spa ?? 0,
      spd: mon.boosts?.spd ?? 0,
      spe: mon.boosts?.spe ?? 0,
    },
    status: mon.status || undefined,
  });

  // Override base stats & types with Radical Red v4.1's exact data!
  if (sp) {
    const bs = getSpeciesBaseStats(sp);
    p.species = {
      ...p.species,
      baseStats: {
        hp: bs.hp,
        atk: bs.atk,
        def: bs.def,
        spa: bs.spa,
        spd: bs.spd,
        spe: bs.spe,
      },
      types: (rrTypes.length >= 2 ? [rrTypes[0], rrTypes[1]] : [rrTypes[0]]) as [typeof p.types[0]] | [typeof p.types[0], typeof p.types[0]],
    };
    p.types = p.species.types;
    const statIds: StatID[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    for (const s of statIds) {
      const val = calcStat(GEN9, s, bs[s], ivs[s], evs[s], mon.level, validNature);
      p.rawStats[s] = val;
      p.stats[s] = val;
    }
    p.originalCurHP = Math.max(1, Math.round((p.maxHP() * (mon.curHpPct ?? 100)) / 100));
  }

  return { pokemon: p, types: rrTypes, customAbility: normAb };
}

function buildSmogonMove(moveName: string, data: AtlasDataset, attackerTypes: string[], attackerAbility: string): { move: Move; entry?: MoveEntry; displayName: string; typeName: string; category: 'Physical' | 'Special' | 'Status'; bp: number; acc: number; priority: number } {
  const entry = resolveMoveByName(moveName, data);
  const displayName = entry?.name || moveName;
  const norm = normalizeText(moveName);

  let smogonName = SMOGON_MOVE_MAP.get(norm);
  if (!smogonName && entry) {
    smogonName = SMOGON_MOVE_MAP.get(normalizeText(entry.name));
  }
  if (!smogonName && MOVE_TO_SMOGON[norm]) {
    smogonName = MOVE_TO_SMOGON[norm];
  }
  if (!smogonName && norm.startsWith('hidden power')) {
    smogonName = 'Hidden Power';
    const hpType = moveName.replace(/^hidden power\s*/i, '').trim();
    const matched = SMOGON_MOVE_MAP.get(normalizeText(`Hidden Power ${hpType}`));
    if (matched) smogonName = matched;
  }

  const category: 'Physical' | 'Special' | 'Status' = entry
    ? entry.split === 0
      ? 'Physical'
      : entry.split === 1
        ? 'Special'
        : 'Status'
    : 'Physical';

  const typeName = entry ? getTypeName(entry.type, data) : 'Normal';
  const bp = entry ? (entry.power > 1 ? entry.power : 0) : 0;
  const acc = entry ? (entry.accuracy === 0 ? 100 : entry.accuracy) : 100;
  const priority = isPriorityMove(displayName, entry, attackerAbility);

  const fallbackMove = smogonName || (category === 'Status' ? 'Splash' : category === 'Special' ? 'Swift' : 'Tackle');
  const overrides: Record<string, unknown> = {};
  if (entry) {
    if (entry.power > 1) overrides.basePower = entry.power;
    overrides.type = typeName;
    overrides.category = category;
    if (priority !== 0) overrides.priority = priority;
  }
  if (displayName.toLowerCase() === 'aura wheel' && attackerTypes.includes('Dark')) {
    // default
  }

  const move = new Move(GEN9, fallbackMove, { overrides: Object.keys(overrides).length ? overrides : undefined });
  return {
    move,
    entry,
    displayName,
    typeName: (move.type || typeName) as string,
    category: (move.category || category) as 'Physical' | 'Special' | 'Status',
    bp: move.bp || bp,
    acc,
    priority,
  };
}

export function isGrounded(mon: CalcMonSet, types: string[], field: FieldState): boolean {
  if (field.isGravity) return true;
  if (mon.item.toLowerCase() === 'iron ball') return true;
  if (mon.item.toLowerCase() === 'air balloon') return false;
  if (mon.ability.toLowerCase() === 'levitate') return false;
  if (types.some((t) => t.toLowerCase() === 'flying')) return false;
  return true;
}

export function calcHazardDamage(
  mon: CalcMonSet,
  data: AtlasDataset,
  side: { sr: boolean; spikes: number; tspikes: number },
  field: FieldState,
  minGrind = true,
): { dmg: number; pct: number; fainted: boolean; details: string[] } {
  const stats = computeMonStats(mon, data, minGrind);
  const sp = mon.speciesId != null ? data.speciesById[mon.speciesId] : resolveSpeciesByName(mon.speciesName, data);
  const types = sp ? sp.types.map((tid) => getTypeName(tid, data)) : ['Normal'];
  const ab = mon.ability.toLowerCase();
  const item = mon.item.toLowerCase();
  if (ab === 'magic guard' || item === 'heavy-duty boots') {
    return { dmg: 0, pct: 0, fainted: false, details: [] };
  }

  let dmg = 0;
  const details: string[] = [];
  if (side.sr && normalizeText(ab) !== 'mountaineer') {
    const eff = calcTypeEffectiveness('Rock', types, data);
    const srDmg = Math.max(1, Math.floor((stats.hp * eff) / 8));
    dmg += srDmg;
    details.push(`SR ${Math.round((srDmg / stats.hp) * 100)}%`);
  }
  if (side.spikes > 0 && isGrounded(mon, types, field)) {
    const frac = side.spikes === 1 ? 8 : side.spikes === 2 ? 6 : 4;
    const spDmg = Math.max(1, Math.floor(stats.hp / frac));
    dmg += spDmg;
    details.push(`Spikes ${Math.round((spDmg / stats.hp) * 100)}%`);
  }
  const curHp = Math.max(1, Math.round((stats.hp * (mon.curHpPct ?? 100)) / 100));
  return {
    dmg,
    pct: Math.round((dmg / stats.hp) * 1000) / 10,
    fainted: dmg >= curHp,
    details,
  };
}

export function calcSingleMove(
  attacker: CalcMonSet,
  defender: CalcMonSet,
  moveName: string,
  data: AtlasDataset,
  fieldState: FieldState,
  attackerSide: 'player' | 'boss',
  minGrind = true,
  opts?: { isHelpingHand?: boolean; isFriendGuard?: boolean },
): MoveCalcResult {
  const atkBuilt = buildSmogonPokemon(attacker, data, minGrind);
  const defBuilt = buildSmogonPokemon(defender, data, minGrind);
  const mvBuilt = buildSmogonMove(moveName, data, atkBuilt.types, atkBuilt.customAbility);

  const mvTarget = mvBuilt.move.target;
  const isSpread = mvBuilt.category !== 'Status' && (mvTarget === 'allAdjacent' || mvTarget === 'allAdjacentFoes');
  const hitsAlly = mvBuilt.category !== 'Status' && mvTarget === 'allAdjacent';

  const defMaxHp = defBuilt.pokemon.maxHP();
  const defCurHp = Math.max(1, Math.round((defMaxHp * (defender.curHpPct ?? 100)) / 100));

  const isHelpingHand = opts?.isHelpingHand ?? (attackerSide === 'player' ? fieldState.playerHelpingHand : fieldState.bossHelpingHand) ?? false;
  const isFriendGuard = opts?.isFriendGuard ?? (attackerSide === 'player' ? fieldState.bossFriendGuard : fieldState.playerFriendGuard) ?? false;

  const field = new Field({
    gameType: fieldState.gameType === 'Doubles' ? 'Doubles' : 'Singles',
    weather: fieldState.weather || undefined,
    terrain: fieldState.terrain || undefined,
    isGravity: fieldState.isGravity,
    attackerSide: new Side({
      isReflect: attackerSide === 'player' ? fieldState.playerReflect : fieldState.bossReflect,
      isLightScreen: attackerSide === 'player' ? fieldState.playerLightScreen : fieldState.bossLightScreen,
      isAuroraVeil: attackerSide === 'player' ? fieldState.playerAuroraVeil : fieldState.bossAuroraVeil,
      isTailwind: attackerSide === 'player' ? fieldState.playerTailwind : fieldState.bossTailwind,
      isHelpingHand,
    }),
    defenderSide: new Side({
      isReflect: attackerSide === 'player' ? fieldState.bossReflect : fieldState.playerReflect,
      isLightScreen: attackerSide === 'player' ? fieldState.bossLightScreen : fieldState.playerLightScreen,
      isAuroraVeil: attackerSide === 'player' ? fieldState.bossAuroraVeil : fieldState.playerAuroraVeil,
      isTailwind: attackerSide === 'player' ? fieldState.bossTailwind : fieldState.playerTailwind,
      isSR: attackerSide === 'player' ? fieldState.bossSR : fieldState.playerSR,
      spikes: attackerSide === 'player' ? fieldState.bossSpikes : fieldState.playerSpikes,
      isFriendGuard,
    }),
  });

  if (mvBuilt.category === 'Status') {
    return {
      moveName: mvBuilt.displayName,
      moveId: mvBuilt.entry?.id,
      moveEntry: mvBuilt.entry,
      type: mvBuilt.typeName,
      category: 'Status',
      power: 0,
      accuracy: mvBuilt.acc,
      priority: mvBuilt.priority,
      rolls: [0],
      minDmg: 0,
      maxDmg: 0,
      minPct: 0,
      maxPct: 0,
      defenderMaxHp: defMaxHp,
      defenderCurHp: defCurHp,
      aiDmg: 0,
      aiPct: 0,
      aiSeesKO: false,
      realCanOHKO: false,
      guaranteedOHKO: false,
      highRollBlindSpot: false,
      is2HKO: false,
      is3HKO: false,
      effectiveness: 1,
      koText: 'Status',
      desc: `${mvBuilt.displayName} (Status move)`,
      isImmune: false,
      isSpread: false,
      hitsAlly: false,
    };
  }

  // Check RR custom immunity abilities / typing
  const defAb = defBuilt.customAbility;
  const atkAb = atkBuilt.customAbility;
  const ignoresAb = atkAb === 'mold breaker' || atkAb === 'teravolt' || atkAb === 'turboblaze';
  const effRaw = calcTypeEffectiveness(mvBuilt.typeName, defBuilt.types, data);

  let isImmune = false;
  let immunityReason: string | undefined;
  const isBoneZoneHit = atkAb === 'bone zone' && mvBuilt.displayName.toLowerCase().includes('bone');

  if (effRaw === 0 && !(atkAb === 'scrappy' && defBuilt.types.includes('Ghost') && (mvBuilt.typeName === 'Normal' || mvBuilt.typeName === 'Fighting')) && !isBoneZoneHit) {
    isImmune = true;
    immunityReason = 'Type immunity';
  }
  if (!ignoresAb && !isImmune) {
    const abImm = TYPE_IMMUNITY_ABILITIES[defAb];
    if (abImm && abImm.type.toLowerCase() === mvBuilt.typeName.toLowerCase()) {
      if (!(abImm.label === 'Levitate' && (fieldState.isGravity || defender.item.toLowerCase() === 'iron ball'))) {
        isImmune = true;
        immunityReason = `${abImm.label}`;
      }
    } else if (defAb === 'soundproof' && isSoundMove(mvBuilt.displayName)) {
      isImmune = true;
      immunityReason = 'Soundproof';
    } else if (defAb === 'bulletproof' && isBallMove(mvBuilt.displayName)) {
      isImmune = true;
      immunityReason = 'Bulletproof';
    } else if (defAb === 'wind rider' && isWindMove(mvBuilt.displayName)) {
      isImmune = true;
      immunityReason = 'Wind Rider';
    } else if ((defAb === 'dazzling' || defAb === 'queenly majesty' || defAb === 'armor tail') && mvBuilt.priority > 0) {
      isImmune = true;
      immunityReason = defender.ability;
    } else if (defAb === 'wonder guard' && effRaw < 2) {
      isImmune = true;
      immunityReason = 'Wonder Guard';
    }
  }
  if (!isImmune && mvBuilt.priority > 0 && fieldState.terrain === 'Psychic' && isGrounded(defender, defBuilt.types, fieldState)) {
    isImmune = true;
    immunityReason = 'Psychic Terrain';
  }
  if (!isImmune && mvBuilt.typeName === 'Ground' && defender.item.toLowerCase() === 'air balloon' && !fieldState.isGravity) {
    isImmune = true;
    immunityReason = 'Air Balloon';
  }

  let rolls: number[] = [0];
  let desc = '';
  let koText = 'Immune';

  if (!isImmune) {
    const mvLowPre = mvBuilt.displayName.toLowerCase();
    if (COUNTER_MOVES.has(mvLowPre)) {
      return {
        moveName: mvBuilt.displayName,
        moveId: mvBuilt.entry?.id,
        moveEntry: mvBuilt.entry,
        type: mvBuilt.typeName,
        category: mvBuilt.category,
        power: 0,
        accuracy: mvBuilt.acc,
        priority: mvBuilt.priority,
        rolls: [0],
        minDmg: 0,
        maxDmg: 0,
        minPct: 0,
        maxPct: 0,
        defenderMaxHp: defMaxHp,
        defenderCurHp: defCurHp,
        aiDmg: 0,
        aiPct: 0,
        aiSeesKO: false,
        realCanOHKO: false,
        guaranteedOHKO: false,
        highRollBlindSpot: false,
        is2HKO: false,
        is3HKO: false,
        effectiveness: effRaw,
        koText: 'Counter / Var',
        desc: `${mvBuilt.displayName} deals damage based on the opponent's last hit.`,
        isImmune: false,
      };
    }

    let result;
    try {
      result = calculate(GEN9, atkBuilt.pokemon, defBuilt.pokemon, mvBuilt.move, field);
    } catch {
      const safeType = mvBuilt.typeName as typeof atkBuilt.pokemon.types[0];
      result = calculate(
        GEN9,
        atkBuilt.pokemon,
        defBuilt.pokemon,
        new Move(GEN9, mvBuilt.category === 'Special' ? 'Swift' : 'Tackle', {
          overrides: { basePower: mvBuilt.bp || 60, type: safeType, category: mvBuilt.category },
        }),
        field,
      );
    }

    const rawRolls = result.damage;
    let isMultiHit = false;
    if (Array.isArray(rawRolls)) {
      if (rawRolls.length > 0 && Array.isArray(rawRolls[0])) {
        // Multi-hit moves (Dual Wingbeat, Surging Strikes, Scale Shot, Water Shuriken, Parental Bond, etc.):
        // @smogon/calc returns number[][] where each inner array is the 16 rolls for that hit.
        const hitArrays = rawRolls as number[][];
        isMultiHit = hitArrays.length > 1;
        const rollCount = hitArrays[0].length || 16;
        rolls = Array.from({ length: rollCount }, (_, i) =>
          hitArrays.reduce((sum, hit) => sum + (hit[i] ?? hit[0] ?? 0), 0),
        );
      } else {
        rolls = rawRolls as number[];
      }
    } else if (typeof rawRolls === 'number') {
      rolls = [rawRolls];
    } else {
      rolls = [0];
    }

    // Apply Radical Red custom ability multipliers not built into @smogon/calc
    let rrMult = 1;
    const mvLow = mvBuilt.displayName.toLowerCase();
    const atkAbKey = atkAb.replace(/!/g, '');
    if (atkAbKey === 'feline prowess' && mvBuilt.category === 'Special') rrMult *= 2;
    if (atkAbKey === 'sage power' && mvBuilt.category === 'Special') rrMult *= 1.5;
    if ((atkAbKey === 'bull rush' || atkAbKey === 'quill rush') && fieldState.isTurnOne && mvBuilt.category === 'Physical') rrMult *= 1.2;
    if (atkAbKey === 'striker' && KICK_MOVES.has(mvLow)) rrMult *= 1.3;
    if (atkAbKey === 'fatal precision' && effRaw >= 2) rrMult *= 1.2;
    if (atkAbKey === 'oraoraoraora' && PUNCH_MOVES.has(mvLow)) {
      rrMult *= 1.5;
      isMultiHit = true;
    }
    if (atkAbKey === 'strong jaw' && CUSTOM_BITE_MOVES.has(mvLow)) rrMult *= 1.5;
    if (isBoneZoneHit && effRaw > 0 && effRaw < 1) rrMult *= 1 / effRaw;
    if (defAb === 'primal armor' && effRaw >= 2 && !ignoresAb) rrMult *= 0.5;
    if (defAb === 'ice scales' && mvBuilt.category === 'Special' && !SMOGON_ABILITY_MAP.has(defAb)) rrMult *= 0.5;

    if (rrMult !== 1) {
      rolls = rolls.map((r) => Math.max(1, Math.floor(r * rrMult)));
    }

    // Fixed damage overrides
    if (mvLow === 'seismic toss' || mvLow === 'night shade') {
      rolls = [attacker.level];
    } else if (mvLow === 'super fang' || mvLow === 'ruination' || mvLow === "nature's madness") {
      rolls = [Math.max(1, Math.floor(defCurHp / 2))];
    } else if (mvLow === 'endeavor') {
      const atkCurHp = Math.max(1, Math.round((atkBuilt.pokemon.maxHP() * (attacker.curHpPct ?? 100)) / 100));
      rolls = [Math.max(0, defCurHp - atkCurHp)];
    }

    // Handle Sturdy / Focus Sash capping single hit at HP - 1 when at full HP (multi-hit moves break them!)
    const hasSashOrSturdy =
      !isMultiHit &&
      (defender.curHpPct ?? 100) >= 100 &&
      (normalizeText(defender.item || '') === 'focus sash' || (defAb === 'sturdy' && !ignoresAb));

    try {
      desc = result.desc();
    } catch {
      const minR = Math.min(...rolls);
      const maxR = Math.max(...rolls);
      desc = `${attacker.speciesName} ${mvBuilt.displayName} vs. ${defender.speciesName}: ${minR}–${maxR} / ${defMaxHp}`;
    }
    if (rrMult !== 1) {
      desc += ` [RR ${rrMult}x ability]`;
    }

    const minRaw = Math.min(...rolls);
    const maxRaw = Math.max(...rolls);
    const minDmg = hasSashOrSturdy ? Math.min(minRaw, Math.max(0, defCurHp - 1)) : minRaw;
    const maxDmg = hasSashOrSturdy ? Math.min(maxRaw, Math.max(0, defCurHp - 1)) : maxRaw;

    // Radical Red 4.1 exact AI damage formula (0x09087080): floor(maxRoll * 93 / 100), capped at defender's curHP
    const aiDmg = Math.min(defCurHp, Math.floor((maxDmg * 93) / 100));
    const minPct = Math.round((minDmg / defMaxHp) * 1000) / 10;
    const maxPct = Math.round((maxDmg / defMaxHp) * 1000) / 10;
    const aiPct = Math.round((aiDmg / defMaxHp) * 1000) / 10;

    const realCanOHKO = maxDmg >= defCurHp && !hasSashOrSturdy;
    const guaranteedOHKO = minDmg >= defCurHp && !hasSashOrSturdy;
    const aiSeesKO = aiDmg >= defCurHp && !hasSashOrSturdy;
    const highRollBlindSpot = realCanOHKO && !aiSeesKO;
    const is2HKO = maxDmg * 2 >= defCurHp;
    const is3HKO = maxDmg * 3 >= defCurHp;

    const koCount = hasSashOrSturdy ? 0 : rolls.filter((r) => r >= defCurHp).length;
    if (guaranteedOHKO) koText = 'Guaranteed OHKO';
    else if (realCanOHKO) koText = `${Math.round((koCount / rolls.length) * 100)}% OHKO`;
    else if (hasSashOrSturdy && maxRaw >= defCurHp) koText = 'Survives w/ 1 HP (Sash/Sturdy)';
    else if (minDmg * 2 >= defCurHp) koText = 'Guaranteed 2HKO';
    else if (is2HKO) koText = 'Chance to 2HKO';
    else if (minDmg * 3 >= defCurHp) koText = '3HKO';
    else if (is3HKO) koText = 'Chance to 3HKO';
    else if (maxDmg > 0) koText = `${Math.ceil(defCurHp / maxDmg)}HKO+`;
    else koText = '0 dmg';

    return {
      moveName: mvBuilt.displayName,
      moveId: mvBuilt.entry?.id,
      moveEntry: mvBuilt.entry,
      type: mvBuilt.typeName,
      category: mvBuilt.category,
      power: mvBuilt.bp,
      accuracy: mvBuilt.acc,
      priority: mvBuilt.priority,
      rolls,
      minDmg,
      maxDmg,
      minPct,
      maxPct,
      defenderMaxHp: defMaxHp,
      defenderCurHp: defCurHp,
      aiDmg,
      aiPct,
      aiSeesKO,
      realCanOHKO,
      guaranteedOHKO,
      highRollBlindSpot,
      is2HKO,
      is3HKO,
      effectiveness: effRaw,
      koText,
      desc,
      isImmune: maxDmg === 0,
      immunityReason: maxDmg === 0 ? '0 damage' : undefined,
      isSpread,
      hitsAlly,
    };
  }

  return {
    moveName: mvBuilt.displayName,
    moveId: mvBuilt.entry?.id,
    moveEntry: mvBuilt.entry,
    type: mvBuilt.typeName,
    category: mvBuilt.category,
    power: mvBuilt.bp,
    accuracy: mvBuilt.acc,
    priority: mvBuilt.priority,
    rolls: [0],
    minDmg: 0,
    maxDmg: 0,
    minPct: 0,
    maxPct: 0,
    defenderMaxHp: defMaxHp,
    defenderCurHp: defCurHp,
    aiDmg: 0,
    aiPct: 0,
    aiSeesKO: false,
    realCanOHKO: false,
    guaranteedOHKO: false,
    highRollBlindSpot: false,
    is2HKO: false,
    is3HKO: false,
    effectiveness: 0,
    koText: `Immune (${immunityReason || '0x'})`,
    desc: `${mvBuilt.displayName} does not affect ${defender.speciesName} (${immunityReason}).`,
    isImmune: true,
    immunityReason,
    isSpread,
    hitsAlly,
  };
}
