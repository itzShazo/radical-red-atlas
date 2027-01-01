import type { AtlasDataset, CalcMonSet } from '../types';
import {
  calcHazardDamage,
  calcSingleMove,
  computeMonStats,
  getEffectiveSpeed,
  getTypeName,
  isGrounded,
  type FieldState,
  type MoveCalcResult,
} from './calcEngine';
import { resolveSpeciesByName } from './pokepaste';

/**
 * Radical Red v4.1 AI Predictor
 *
 * Rules grounded in the open-source ROM-verified guides:
 * - Owakeningowl/radical-red-ai (docs/doc.txt — decompiled RR 4.1 C source)
 * - senorale/radical-red-battle-ai (docs/singles/move-or-switch.md & post-ko-switch-in.md)
 * - Skeli789/Complete-Fire-Red-Upgrade (src/Battle_AI/)
 */

export type AiStyle =
  | 'Baton Pass'
  | 'Phazer'
  | 'Cleric'
  | 'Stall'
  | 'Attacker'
  | 'Screens'
  | 'Hazards'
  | 'Setup'
  | 'Status';

export interface ScoredMove {
  calc: MoveCalcResult;
  score: number; // relative to base 100 (shown as delta from 100 like Owakeningowl guide)
  rawScore: number; // actual internal 100-based score
  reasons: { label: string; delta: number }[];
  pickPct: number; // % chance considering ties
  isTop: boolean;
}

export interface HardSwitchAlert {
  triggered: boolean;
  reasons: string[];
  chancePct: number; // 75% in RR 4.1 (25% stay-in RNG)
}

export interface SwitchInScore {
  index: number;
  mon: CalcMonSet;
  actualScore: number; // v4.1 WITH bench damage cache bug (0 offense)
  theoreticalScore: number; // WITHOUT cache bug (full offense)
  actualReasons: { label: string; delta: number }[];
  theoreticalReasons: { label: string; delta: number }[];
  hazardDmg: ReturnType<typeof calcHazardDamage>;
  outspeeds: boolean;
  resistsAll: boolean;
  getsOHKOd: boolean;
  gets2HKOd: boolean;
  skipped?: string;
  tieNote?: string;
  removalOverride?: boolean;
}

export interface AiAnalysis {
  bossStyle: AiStyle;
  playerStyle: AiStyle;
  bossMoves: ScoredMove[];
  playerMoves: ScoredMove[];
  predictedPlayerMove: string | 'Switch';
  playerPredictedToSwitch: boolean;
  hardSwitch: HardSwitchAlert;
  switchIns: SwitchInScore[];
  playerSpe: number;
  bossSpe: number;
  bossMovesFirst: boolean;
  speedTie: boolean;
}

const HAZARD_MOVES = new Set(['stealth rock', 'spikes', 'toxic spikes', 'sticky web']);
const SCREEN_MOVES = new Set(['reflect', 'light screen', 'aurora veil']);
const PHAZE_MOVES = new Set(['roar', 'whirlwind', 'dragon tail', 'circle throw']);
const CLERIC_MOVES = new Set(['wish', 'heal bell', 'aromatherapy']);
const SLEEP_MOVES = new Set(['spore', 'sleep powder', 'hypnosis', 'lovely kiss', 'dark void', 'sing', 'grass whistle', 'yawn', 'dark hole']);
const RECOVERY_MOVES = new Set([
  'recover', 'roost', 'slack off', 'soft-boiled', 'milk drink', 'moonlight', 'morning sun',
  'synthesis', 'shore up', 'wish', 'strength sap', 'heal order', 'life dew',
]);
const PIVOT_MOVES = new Set(['u-turn', 'volt switch', 'flip turn', 'parting shot', 'teleport', 'baton pass', 'chilly reception', 'shed tail']);
const PROTECT_MOVES = new Set(['protect', 'detect', 'spiky shield', 'baneful bunker', "king's shield", 'silk trap', 'obstruct', 'burning bulwark']);
const TRAP_MOVES = new Set(['mean look', 'spider web', 'block', 'wrap', 'bind', 'fire spin', 'whirlpool', 'sand tomb', 'infestation', 'clamp', 'magma storm', 'snap trap', 'thunder cage']);
const BOOST_MOVES = new Set([
  'swords dance', 'dragon dance', 'calm mind', 'nasty plot', 'bulk up', 'iron defense', 'acid armor',
  'quiver dance', 'shell smash', 'agility', 'rock polish', 'autotomize', 'shift gear', 'belly drum',
  'coil', 'work up', 'hone claws', 'tail glow', 'victory dance', 'fillet away', 'tidy up', 'growth',
  'amnesia', 'cosmic power', 'cotton guard', 'curse', 'flame charge', 'trailblaze', 'power-up punch',
  'no retreat', 'clangorous soul', 'meteor beam',
]);
const SPEED_BOOST_MOVES = new Set([
  'dragon dance', 'quiver dance', 'shell smash', 'agility', 'rock polish', 'autotomize',
  'shift gear', 'victory dance', 'fillet away', 'tidy up', 'flame charge', 'trailblaze', 'no retreat', 'clangorous soul',
]);
const OFFENSIVE_BOOST_MOVES = new Set([
  'swords dance', 'dragon dance', 'calm mind', 'nasty plot', 'bulk up', 'quiver dance', 'shell smash',
  'shift gear', 'belly drum', 'coil', 'work up', 'hone claws', 'tail glow', 'victory dance', 'fillet away',
  'tidy up', 'growth', 'curse', 'power-up punch', 'no retreat', 'clangorous soul', 'meteor beam',
]);
const POWDER_MOVES = new Set(['spore', 'sleep powder', 'stun spore', 'poison powder', 'rage powder', 'cotton spore']);
const SPEED_DROP_ATTACKS = new Set([
  'bulldoze', 'rock tomb', 'icy wind', 'mud shot', 'electroweb', 'low sweep',
  'drum beating', 'glaciate', 'pounce', 'bubble beam',
]);
const PHAZE_OR_HAZE_MOVES = new Set(['roar', 'whirlwind', 'dragon tail', 'circle throw', 'haze', 'clear smog']);
const STAT_DROP_IMMUNE_ABILITIES = new Set(['clear body', 'white smoke', 'full metal body', 'mirror armor', 'contrary']);

function getMoveNameLow(m: MoveCalcResult): string {
  return m.moveName.toLowerCase();
}

function getTypes(mon: CalcMonSet, data: AtlasDataset): string[] {
  const sp = mon.speciesId != null ? data.speciesById[mon.speciesId] : resolveSpeciesByName(mon.speciesName, data);
  return sp ? sp.types.map((t) => getTypeName(t, data)) : ['Normal'];
}

export function classifyAiStyle(
  mon: CalcMonSet,
  moveCalcs: MoveCalcResult[],
  hasBench: boolean,
  targetHazardsUp: { sr: boolean; spikes: number; tspikes: number; webs: boolean },
  selfAuroraVeilUp = false,
): AiStyle {
  const names = moveCalcs.map(getMoveNameLow);
  const item = mon.item.toLowerCase();
  const ab = mon.ability.toLowerCase();
  const hasAttack = (n: string) => moveCalcs.some((m) => getMoveNameLow(m) === n);
  const attacks = moveCalcs.filter((m) => m.category !== 'Status');
  const statusMoves = moveCalcs.filter((m) => m.category === 'Status');
  const hasBoost = moveCalcs.some((m) => BOOST_MOVES.has(getMoveNameLow(m)));
  const hasUnmaxedHazard = names.some((n) => {
    if (n === 'stealth rock') return !targetHazardsUp.sr;
    if (n === 'spikes') return targetHazardsUp.spikes < 3;
    if (n === 'toxic spikes') return targetHazardsUp.tspikes < 2;
    if (n === 'sticky web') return !targetHazardsUp.webs;
    return false;
  });
  const hasUsableScreen = names.some((n) => n === 'reflect' || n === 'light screen' || (n === 'aurora veil' && !selfAuroraVeilUp));

  if (hasAttack('baton pass') && hasBench) return 'Baton Pass';
  if (hasAttack('haze') || hasAttack('clear smog')) return 'Phazer';
  if (names.some((n) => CLERIC_MOVES.has(n))) return 'Cleric';
  if (names.some((n) => TRAP_MOVES.has(n))) return 'Stall';
  if (item.startsWith('choice ') || item === 'assault vest' || ab === 'sage power') return 'Attacker';
  if (hasUsableScreen) return 'Screens';
  if (hasUnmaxedHazard && names.some((n) => PHAZE_MOVES.has(n))) return 'Phazer';
  if (hasUnmaxedHazard) return 'Hazards';
  if (attacks.length >= 3 && hasBoost) return 'Setup';
  if (attacks.length >= 3 && statusMoves.length >= 1) return 'Status';
  if (attacks.length >= 4) return 'Attacker';
  if (hasAttack('leech seed') && names.some((n) => PROTECT_MOVES.has(n))) return 'Stall';
  if (attacks.length === 2 && hasBoost) return 'Setup';
  if (attacks.length === 2 && (statusMoves.length >= 1 || names.some((n) => PHAZE_MOVES.has(n)))) return 'Status';
  return 'Stall';
}

function scoreStatusMove(
  mv: MoveCalcResult,
  style: AiStyle,
  attacker: CalcMonSet,
  defender: CalcMonSet,
  defTypes: string[],
  defMoves: MoveCalcResult[],
  field: FieldState,
  attackerFaster: boolean,
  defCan2HKO: boolean,
  defCanOHKO: boolean,
  defPredictedPhysicalKO: boolean,
  defSideHazards: { sr: boolean; spikes: number; tspikes: number; webs: boolean },
  isBossAttacker: boolean,
): { delta: number; label: string }[] {
  const n = getMoveNameLow(mv);
  const reasons: { label: string; delta: number }[] = [];
  const defAb = defender.ability.toLowerCase();
  const atkHp = attacker.curHpPct ?? 100;
  const defHasStatusMove = defMoves.some((m) => m.category === 'Status');
  const defHasPhys = defMoves.some((m) => m.category === 'Physical');

  // Immunities / waste penalties
  if (POWDER_MOVES.has(n) && (defTypes.includes('Grass') || defAb === 'overcoat' || defender.item.toLowerCase() === 'safety goggles')) {
    reasons.push({ label: 'Blocked powder', delta: -10 });
    return reasons;
  }
  if (defAb === 'magic bounce' && ['taunt', 'toxic', 'will-o-wisp', 'thunder wave', 'stealth rock', 'spikes', 'toxic spikes', 'sticky web', 'leech seed', 'roar', 'whirlwind'].includes(n)) {
    reasons.push({ label: 'Magic Bounce', delta: -15 });
    return reasons;
  }
  if (defAb === 'good as gold') {
    reasons.push({ label: 'Good as Gold', delta: -15 });
    return reasons;
  }
  if (attacker.ability.toLowerCase() === 'prankster' && defTypes.includes('Dark')) {
    reasons.push({ label: 'Prankster vs Dark', delta: -15 });
    return reasons;
  }

  // Taunt (+8 to +15 in RR 4.1 when player has ANY usable status move!)
  if (n === 'taunt') {
    if (defHasStatusMove) {
      const table: Record<AiStyle, number> = {
        Attacker: 8, Setup: 14, Status: 15, Stall: 14, 'Baton Pass': 9,
        Cleric: 14, Screens: 13, Phazer: 15, Hazards: 11,
      };
      reasons.push({ label: 'Taunt vs status', delta: table[style] });
    } else {
      reasons.push({ label: 'No status moves', delta: -10 });
    }
    return reasons;
  }

  // Sleep / Yawn
  if (SLEEP_MOVES.has(n)) {
    if (defender.status || defAb === 'purifying salt') {
      reasons.push({ label: defAb === 'purifying salt' ? 'Purifying Salt' : 'Already statused', delta: -10 });
    } else if (field.terrain === 'Electric' || field.terrain === 'Misty') {
      reasons.push({ label: `${field.terrain} Terrain`, delta: -10 });
    } else {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 9, Status: 8, Stall: 6, 'Baton Pass': 9,
        Cleric: 7, Screens: 8, Phazer: 9, Hazards: 8,
      };
      if (table[style] > 0) reasons.push({ label: `Sleep (${style})`, delta: table[style] });
    }
    return reasons;
  }

  // Toxic / poison (Corrosion bypasses Poison/Steel typing)
  if (n === 'toxic' || n === 'poison gas') {
    const hasCorrosion = attacker.ability.toLowerCase() === 'corrosion';
    const poisonBlocked =
      Boolean(defender.status) ||
      defAb === 'immunity' ||
      defAb === 'purifying salt' ||
      (!hasCorrosion && (defTypes.includes('Poison') || defTypes.includes('Steel')));
    if (poisonBlocked) {
      reasons.push({ label: defAb === 'purifying salt' ? 'Purifying Salt' : 'Status immune', delta: -10 });
    } else {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: defCan2HKO ? 0 : 4, Status: 5, Stall: 4, 'Baton Pass': 0,
        Cleric: 4, Screens: 3, Phazer: 5, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: `Toxic (${style})`, delta: table[style] });
    }
    return reasons;
  }

  // Will-O-Wisp
  if (n === 'will-o-wisp') {
    if (defender.status || defTypes.includes('Fire') || defAb === 'flash fire' || defAb === 'thermal exchange' || defAb === 'purifying salt') {
      reasons.push({ label: defAb === 'purifying salt' ? 'Purifying Salt' : 'Burn immune', delta: -10 });
    } else if (defPredictedPhysicalKO) {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 0, Status: 7, Stall: 6, 'Baton Pass': 1,
        Cleric: 6, Screens: 5, Phazer: 7, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: 'Burn vs phys KO', delta: table[style] });
    } else if (defHasPhys) {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: defCan2HKO ? 0 : 5, Status: 6, Stall: 5, 'Baton Pass': 0,
        Cleric: 5, Screens: 4, Phazer: 6, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: 'Burn vs phys', delta: table[style] });
    }
    return reasons;
  }

  // Thunder Wave / Paralysis
  if (n === 'thunder wave' || n === 'glare' || n === 'stun spore') {
    if (defender.status || defAb === 'purifying salt' || (n === 'thunder wave' && (defTypes.includes('Ground') || defTypes.includes('Electric'))) || defAb === 'limber') {
      reasons.push({ label: defAb === 'purifying salt' ? 'Purifying Salt' : 'Para immune', delta: -10 });
    } else if (!attackerFaster) {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: defCan2HKO ? 0 : 5, Status: 6, Stall: 5, 'Baton Pass': 0,
        Cleric: 5, Screens: 4, Phazer: 6, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: 'Para slower', delta: table[style] });
    } else {
      const table: Record<AiStyle, number> = {
        Attacker: -2, Setup: defCan2HKO ? 0 : 2, Status: 3, Stall: 2, 'Baton Pass': -2,
        Cleric: 2, Screens: 1, Phazer: 3, Hazards: 1,
      };
      reasons.push({ label: 'Already faster', delta: table[style] });
    }
    return reasons;
  }

  // Leech Seed
  if (n === 'leech seed') {
    if (defTypes.includes('Grass')) {
      reasons.push({ label: 'Grass immune', delta: -10 });
    } else {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: defCan2HKO ? 0 : 6, Status: 7, Stall: 6, 'Baton Pass': 1,
        Cleric: 6, Screens: 5, Phazer: 7, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: `Leech Seed (${style})`, delta: table[style] });
    }
    return reasons;
  }

  // Substitute
  if (n === 'substitute') {
    if (atkHp <= 25) {
      reasons.push({ label: 'Too low HP', delta: -10 });
    } else if (!defCanOHKO) {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 8, Status: 6, Stall: 5, 'Baton Pass': 4,
        Cleric: 4, Screens: 3, Phazer: 5, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: `Substitute (${style})`, delta: table[style] });
    }
    return reasons;
  }

  // Screens
  if (SCREEN_MOVES.has(n)) {
    const active =
      (n === 'reflect' && (isBossAttacker ? field.bossReflect : field.playerReflect)) ||
      (n === 'light screen' && (isBossAttacker ? field.bossLightScreen : field.playerLightScreen)) ||
      (n === 'aurora veil' && ((isBossAttacker ? field.bossAuroraVeil : field.playerAuroraVeil) || field.weather !== 'Snow'));
    if (active) {
      reasons.push({ label: n === 'aurora veil' && field.weather !== 'Snow' ? 'Needs Snow' : 'Screen active', delta: -10 });
    } else {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 0, Status: 0, Stall: 0, 'Baton Pass': 0,
        Cleric: 5, Screens: 15, Phazer: 6, Hazards: 0,
      };
      if (table[style] > 0) reasons.push({ label: `Screen (${style})`, delta: table[style] });
    }
    return reasons;
  }

  // Recovery
  if (RECOVERY_MOVES.has(n)) {
    if (atkHp >= 95) {
      reasons.push({ label: 'Near full HP', delta: -10 });
    } else if (defCanOHKO || (defCan2HKO && atkHp <= 55)) {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 0, Status: 7, Stall: 8, 'Baton Pass': 1,
        Cleric: 6, Screens: 5, Phazer: 8, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: `Heal saves AI (${style})`, delta: table[style] });
    } else if (atkHp <= 50) {
      reasons.push({ label: 'Heal (low HP)', delta: 4 });
    }
    return reasons;
  }

  // Destiny Bond
  if (n === 'destiny bond') {
    if (defCanOHKO || (!attackerFaster && defCan2HKO)) {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 0, Status: 7, Stall: 6, 'Baton Pass': 1,
        Cleric: 6, Screens: 5, Phazer: 7, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: 'Destiny Bond vs KO', delta: table[style] });
    }
    return reasons;
  }

  // Hazards
  if (HAZARD_MOVES.has(n)) {
    const maxed =
      (n === 'stealth rock' && defSideHazards.sr) ||
      (n === 'spikes' && defSideHazards.spikes >= 3) ||
      (n === 'toxic spikes' && defSideHazards.tspikes >= 2) ||
      (n === 'sticky web' && defSideHazards.webs);
    if (maxed) {
      reasons.push({ label: 'Already set (≤3 mons quirk possible!)', delta: -10 });
    } else if (n === 'stealth rock') {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 0, Status: 0, Stall: 0, 'Baton Pass': 4,
        Cleric: 5, Screens: 4, Phazer: 7, Hazards: 6,
      };
      reasons.push({ label: 'Stealth Rock', delta: table[style] || 4 });
    } else {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 0, Status: 0, Stall: 0, 'Baton Pass': 4,
        Cleric: 5, Screens: 4, Phazer: 7, Hazards: 4,
      };
      reasons.push({ label: `${mv.moveName}`, delta: table[style] || 4 });
    }
    return reasons;
  }

  // Stat boosting moves (RR 4.1 Rule 13: good idea to boost checks stage caps & KO/2HKO)
  if (BOOST_MOVES.has(n) && mv.category === 'Status') {
    if (defAb === 'unaware') {
      reasons.push({ label: 'Target Unaware', delta: -10 });
      return reasons;
    }
    const isSpeBoost = SPEED_BOOST_MOVES.has(n);
    const isOffBoost = OFFENSIVE_BOOST_MOVES.has(n);
    const curAtkStage = Math.max(attacker.boosts?.atk ?? 0, attacker.boosts?.spa ?? 0);
    const curSpeStage = attacker.boosts?.spe ?? 0;
    const curDefStage = Math.max(attacker.boosts?.def ?? 0, attacker.boosts?.spd ?? 0);
    const relevantStage = isSpeBoost && !attackerFaster ? curSpeStage : isOffBoost ? curAtkStage : curDefStage;
    if (relevantStage >= 6) {
      reasons.push({ label: 'Already at +6', delta: -10 });
      return reasons;
    }
    if ((attackerFaster && defCanOHKO) || (!attackerFaster && defCan2HKO)) {
      reasons.push({ label: 'Unsafe setup', delta: -4 });
      return reasons;
    }
    const stageCap = attackerFaster ? 3 : 4;
    if (style !== 'Baton Pass' && relevantStage >= stageCap) {
      reasons.push({ label: `Already +${relevantStage} (cap +${stageCap})`, delta: 0 });
      return reasons;
    }
    const foeCanUndo = defMoves.some((m) => PHAZE_OR_HAZE_MOVES.has(getMoveNameLow(m)));
    if (foeCanUndo) {
      reasons.push({ label: 'Foe has Haze/Phaze (50% skip)', delta: 0 });
    }
    if (isSpeBoost && !attackerFaster) {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 6, Status: 0, Stall: 4, 'Baton Pass': 5,
        Cleric: 4, Screens: 3, Phazer: 0, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: `Speed setup (${style})`, delta: table[style] });
    } else if (isOffBoost) {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 5, Status: 0, Stall: 4, 'Baton Pass': 5,
        Cleric: 4, Screens: 3, Phazer: 0, Hazards: 3,
      };
      if (table[style] > 0) reasons.push({ label: `Atk/SpA setup (${style})`, delta: table[style] });
    } else {
      const table: Record<AiStyle, number> = {
        Attacker: 0, Setup: 4, Status: 0, Stall: 4, 'Baton Pass': 4,
        Cleric: 3, Screens: 3, Phazer: 0, Hazards: 2,
      };
      if (table[style] > 0) reasons.push({ label: `Def setup (${style})`, delta: table[style] });
    }
    return reasons;
  }

  // Protect
  if (PROTECT_MOVES.has(n)) {
    if (isBossAttacker && field.bossProtectedLastTurn) {
      reasons.push({ label: 'Double-Protect ok in RR', delta: 2 });
    } else if (defCanOHKO || defCan2HKO) {
      const ab = attacker.ability.toLowerCase();
      if (ab === 'speed boost' || ab === 'moody' || defender.status === 'tox' || defender.status === 'brn') {
        reasons.push({ label: 'Stall / Speed Boost', delta: 6 });
      }
    }
    return reasons;
  }

  // Baton Pass with no boosts
  if (n === 'baton pass') {
    const hasBoosts = Object.values(attacker.boosts || {}).some((v) => (v || 0) > 0);
    if (!hasBoosts) reasons.push({ label: 'No boosts to pass', delta: -6 });
    return reasons;
  }

  // Weather setting
  if (n === 'rain dance' || n === 'sunny day' || n === 'snowscape' || n === 'sandstorm') {
    const table: Record<AiStyle, number> = {
      Attacker: 0, Setup: defCan2HKO ? 0 : 5, Status: 6, Stall: 5, 'Baton Pass': 0,
      Cleric: 5, Screens: 4, Phazer: 6, Hazards: 3,
    };
    if (table[style] > 0) reasons.push({ label: `Weather (${style})`, delta: table[style] });
    return reasons;
  }

  return reasons;
}

function scoreSideMoves(
  attacker: CalcMonSet,
  defender: CalcMonSet,
  calcs: MoveCalcResult[],
  defCalcs: MoveCalcResult[],
  style: AiStyle,
  data: AtlasDataset,
  field: FieldState,
  attackerFaster: boolean,
  defSideHazards: { sr: boolean; spikes: number; tspikes: number; webs: boolean },
  isBossAttacker: boolean,
  predictedDefMove: MoveCalcResult | null,
  defPredictedToSwitch: boolean,
): ScoredMove[] {
  const defTypes = getTypes(defender, data);
  const defCanOHKO = defCalcs.some((m) => m.aiSeesKO);
  const defCan2HKO = defCalcs.some((m) => m.aiDmg * 2 >= m.defenderCurHp && !m.isImmune);
  const defPredictedPhysicalKO = Boolean(
    predictedDefMove && predictedDefMove.category === 'Physical' && predictedDefMove.aiSeesKO,
  );
  const defPredictedStatus = Boolean(predictedDefMove && predictedDefMove.category === 'Status');

  // Identify strongest damaging move(s) (capped at defender current HP)
  let bestDmg = 0;
  for (const m of calcs) {
    if (m.category === 'Status' || m.isImmune) continue;
    if (m.aiDmg > bestDmg) bestDmg = m.aiDmg;
  }
  const strongestIndices = calcs
    .map((m, i) => (m.category !== 'Status' && !m.isImmune && m.aiDmg === bestDmg && bestDmg > 0 ? i : -1))
    .filter((i) => i >= 0);

  // Rule 10 (VERIFIED in RR 4.1 ROM): active AI ignores the player's priority advantage when checking goesFirst.
  // Fast KO accuracy filter (only best-accuracy KO moves get +9)
  const fastKOs = calcs.filter((m) => m.category !== 'Status' && !m.isImmune && m.aiSeesKO && (m.priority > 0 || (attackerFaster && m.priority >= 0)));
  const bestFastKOAcc = fastKOs.length ? Math.max(...fastKOs.map((m) => m.accuracy)) : 0;
  const hasAnyFastKO = fastKOs.length > 0;
  const defAbLow = defender.ability.toLowerCase();

  const slowKOs = calcs.filter((m) => m.category !== 'Status' && !m.isImmune && m.aiSeesKO && !(m.priority > 0 || (attackerFaster && m.priority >= 0)));
  const hasProtect = calcs.some((m) => PROTECT_MOVES.has(getMoveNameLow(m)));
  const hasFakeOut = calcs.some((m) => getMoveNameLow(m) === 'fake out');

  // Last stand: player threatens KO and AI has a move that hits first
  const lastStandIdx =
    defCanOHKO && !hasProtect && !(hasFakeOut && field.isTurnOne)
      ? calcs.reduce((bestI, m, i) => {
          if (m.category === 'Status' || m.isImmune) return bestI;
          const hitsFirst = m.priority > 0 || (attackerFaster && m.priority >= 0);
          if (!hitsFirst) return bestI;
          if (bestI === -1 || m.aiDmg > calcs[bestI].aiDmg) return i;
          return bestI;
        }, -1)
      : -1;

  const slowKOTable: Record<AiStyle, number> = {
    Attacker: 8, Status: 8, Stall: 8, Phazer: 8,
    Setup: 6,
    Cleric: defCan2HKO ? 7 : 6,
    Screens: defCan2HKO ? 9 : 6,
    Hazards: defCan2HKO ? 6 : 3,
    'Baton Pass': defCan2HKO ? 8 : 3,
  };

  // Track which moves have a 50% Speed-drop +3 coinflip (Rule 6) or random +2 strongest tie (Rule 7)
  const speedDropCoinIndices: number[] = [];

  const results: ScoredMove[] = calcs.map((m, idx) => {
    const n = getMoveNameLow(m);
    const reasons: { label: string; delta: number }[] = [];

    if (m.category !== 'Status') {
      if (m.isImmune) {
        const penalty = m.immunityReason && m.immunityReason !== 'Type immunity' && m.immunityReason !== '0 damage' ? -20 : -15;
        reasons.push({ label: m.immunityReason || 'Immune', delta: penalty });
      } else {
        const goesFirst = m.priority > 0 || (attackerFaster && m.priority >= 0);
        const isFastKO = m.aiSeesKO && goesFirst && m.accuracy >= bestFastKOAcc;
        const isSlowKO = m.aiSeesKO && !goesFirst;

        if (!defPredictedToSwitch && isFastKO) {
          reasons.push({ label: 'Fast KO (93% roll)', delta: 9 });
          if (n === 'fell stinger') reasons.push({ label: 'Fell Stinger KO', delta: 9 });
        } else if (!defPredictedToSwitch && isSlowKO && !hasProtect && slowKOs.length > 0) {
          reasons.push({ label: `Slow KO (${style})`, delta: slowKOTable[style] });
        }

        if (idx === lastStandIdx && !isFastKO) {
          if (style !== 'Phazer' && style !== 'Stall') {
            reasons.push({ label: 'Last stand', delta: 9 });
          } else if (m.priority > 0 && !attackerFaster) {
            reasons.push({ label: 'Priority last stand', delta: 9 });
          }
        }

        if (strongestIndices.length === 1 && idx === strongestIndices[0]) {
          reasons.push({ label: 'Strongest attack', delta: 2 });
        } else if (strongestIndices.length > 1 && strongestIndices.includes(idx)) {
          reasons.push({ label: `Strongest tie (1/${strongestIndices.length} +2)`, delta: 2 });
        }

        // Rule 6 (VERIFIED in RR 4.1 ROM): Speed-lowering attacks get +3 on a 50% coinflip when slower
        if (SPEED_DROP_ATTACKS.has(n) && !attackerFaster && !hasAnyFastKO && !m.aiSeesKO) {
          if (defAbLow === 'defiant' || defAbLow === 'competitive') {
            reasons.push({ label: `Triggers ${defender.ability}`, delta: -5 });
          } else if (!STAT_DROP_IMMUNE_ABILITIES.has(defAbLow)) {
            speedDropCoinIndices.push(idx);
            reasons.push({ label: 'Speed drop (50% coin: +3)', delta: 0 });
          }
        }

        // Special RR attack rules
        if (n === 'fake out') {
          if (field.isTurnOne) reasons.push({ label: 'Turn 1 Fake Out', delta: 8 });
          else reasons.push({ label: 'Not turn 1', delta: -10 });
        }
        if (n === 'sucker punch') {
          if (defPredictedStatus) reasons.push({ label: 'Pred status move', delta: -10 });
          else if (defPredictedToSwitch) reasons.push({ label: 'Pred switch', delta: -5 });
        }
        if (n === 'knock off' && defender.item && !m.aiSeesKO) {
          reasons.push({ label: 'Knock Off item', delta: 3 });
        }
        if (n === 'pursuit' && defPredictedToSwitch && style === 'Attacker') {
          reasons.push({ label: 'Pursuit pred switch', delta: 3 });
        }
        if (n === 'counter' || n === 'mirror coat') {
          if (defPredictedStatus) reasons.push({ label: 'Pred status', delta: -10 });
          else reasons.push({ label: 'RR 50% -10 quirk', delta: -5 });
        }
        if (PIVOT_MOVES.has(n) && (defPredictedToSwitch || defCanOHKO)) {
          const pivotBonus = style === 'Attacker' || style === 'Hazards' ? 3 : style === 'Cleric' || style === 'Screens' ? 7 : style === 'Phazer' ? 4 : 9;
          reasons.push({ label: `Pivot (${style})`, delta: pivotBonus });
        }
        if ((n === 'explosion' || n === 'self-destruct') && calcs.some((o) => o.aiSeesKO && o.moveName !== m.moveName)) {
          reasons.push({ label: 'Other KO available', delta: -10 });
        }
      }
    } else {
      const sReasons = scoreStatusMove(
        m, style, attacker, defender, defTypes, defCalcs, field,
        attackerFaster, defCan2HKO, defCanOHKO, defPredictedPhysicalKO,
        defSideHazards, isBossAttacker,
      );
      reasons.push(...sReasons);
    }

    const delta = reasons.reduce((sum, r) => sum + r.delta, 0);
    return {
      calc: m,
      score: delta,
      rawScore: 100 + delta,
      reasons,
      pickPct: 0,
      isTop: false,
    };
  });

  if (results.length > 0) {
    // Exact pick probability across RR 4.1 Speed-drop 50% coinflips (+3) and random strongest ties (+2 to one)
    const coinCount = speedDropCoinIndices.length;
    const coinCombos = 1 << coinCount;
    const strongCombos = strongestIndices.length > 1 ? strongestIndices.length : 1;
    const weight = 1 / (coinCombos * strongCombos);
    const probs = new Array<number>(results.length).fill(0);

    for (let sIdx = 0; sIdx < strongCombos; sIdx++) {
      const chosenStrong = strongestIndices.length > 1 ? strongestIndices[sIdx] : -1;
      for (let mask = 0; mask < coinCombos; mask++) {
        const effScores = results.map((r, i) => {
          let sc = r.score;
          // In a strongest tie, only the randomly selected move keeps the +2
          if (strongestIndices.length > 1 && strongestIndices.includes(i) && i !== chosenStrong) {
            sc -= 2;
          }
          const coinBit = speedDropCoinIndices.indexOf(i);
          if (coinBit >= 0 && (mask & (1 << coinBit)) !== 0) {
            sc += 3;
          }
          return sc;
        });
        const maxEff = Math.max(...effScores);
        const tops = effScores.map((sc, i) => (sc === maxEff ? i : -1)).filter((i) => i >= 0);
        for (const i of tops) {
          probs[i] += weight / tops.length;
        }
      }
    }

    // For displayed score/top flag, treat strongest-tie moves consistently and mark highest pickPct as top
    if (strongestIndices.length > 1) {
      results.forEach((r, i) => {
        if (strongestIndices.includes(i)) {
          // Base score before random +2 tie assignment (keep expected pickPct accurate!)
          r.score -= 2;
          r.rawScore -= 2;
        }
      });
    }
    const maxProb = Math.max(...probs);
    results.forEach((r, i) => {
      r.pickPct = Math.round(probs[i] * 100);
      r.isTop = probs[i] === maxProb && maxProb > 0;
    });
  }

  return results.sort((a, b) => b.pickPct - a.pickPct || b.score - a.score || b.calc.maxDmg - a.calc.maxDmg);
}

export function scoreSwitchIns(
  bossTeam: CalcMonSet[],
  activeBossIdx: number,
  playerMon: CalcMonSet,
  playerMoves: MoveCalcResult[],
  data: AtlasDataset,
  field: FieldState,
  minGrind = true,
): SwitchInScore[] {
  const playerTypes = getTypes(playerMon, data);
  const playerStats = computeMonStats(playerMon, data, minGrind);
  const playerHasPhys = playerMoves.some((m) => m.category === 'Physical' && !m.isImmune);
  const playerHasSpec = playerMoves.some((m) => m.category === 'Special' && !m.isImmune);
  const playerBoostedAtk = Math.floor(playerStats.atk * (Math.max(0, playerMon.boosts?.atk ?? 0) + 2) / 2);
  const playerBoostedSpA = Math.floor(playerStats.spa * (Math.max(0, playerMon.boosts?.spa ?? 0) + 2) / 2);

  const out: SwitchInScore[] = [];

  bossTeam.forEach((bMon, idx) => {
    if (idx === activeBossIdx) return;

    const bTypes = getTypes(bMon, data);
    const haz = calcHazardDamage(
      bMon,
      data,
      { sr: field.bossSR, spikes: field.bossSpikes, tspikes: field.bossTSpikes },
      field,
      minGrind,
    );

    if (bMon.status === 'slp' || bMon.status === 'frz') {
      out.push({
        index: idx, mon: bMon, actualScore: -1, theoreticalScore: -1,
        actualReasons: [], theoreticalReasons: [], hazardDmg: haz,
        outspeeds: false, resistsAll: false, getsOHKOd: false, gets2HKOd: false,
        skipped: bMon.status === 'slp' ? 'Asleep (skipped)' : 'Frozen (skipped)',
      });
      return;
    }
    if (haz.fainted) {
      out.push({
        index: idx, mon: bMon, actualScore: -1, theoreticalScore: -1,
        actualReasons: [], theoreticalReasons: [], hazardDmg: haz,
        outspeeds: false, resistsAll: false, getsOHKOd: false, gets2HKOd: false,
        skipped: 'Faints to hazards',
      });
      return;
    }

    const playerSpe = getEffectiveSpeed(
      playerMon,
      data,
      { tailwind: field.playerTailwind, webs: field.playerWebs },
      field,
      minGrind,
      isGrounded(playerMon, playerTypes, field),
      bMon.ability,
    );

    const bStats = computeMonStats(bMon, data, minGrind);
    const hpAfterHaz = Math.max(1, Math.round((bStats.hp * (bMon.curHpPct ?? 100)) / 100) - haz.dmg);
    const effBenchMon: CalcMonSet = { ...bMon, curHpPct: Math.max(1, (hpAfterHaz / bStats.hp) * 100) };

    const bSpe = getEffectiveSpeed(
      bMon,
      data,
      { tailwind: field.bossTailwind, webs: field.bossWebs },
      field,
      minGrind,
      isGrounded(bMon, bTypes, field),
      playerMon.ability,
    );
    // For benched mons, Speed ties count as FASTER in RR 4.1!
    const outspeeds = field.isTrickRoom ? bSpe <= playerSpe : bSpe >= playerSpe;

    // Passive end-of-turn recovery (Leftovers, Black Sludge on Poison, Self Sufficient)
    const bItemLow = bMon.item.toLowerCase();
    const bAbLow = bMon.ability.toLowerCase();
    const hasPassiveRecovery =
      bItemLow === 'leftovers' ||
      (bItemLow === 'black sludge' && bTypes.includes('Poison')) ||
      bAbLow === 'self sufficient';
    const passiveRec = hasPassiveRecovery ? Math.max(1, Math.floor(bStats.hp / 16)) : 0;

    // Player damage against this benched mon (after hazards)
    const pDmgIntoBench = playerMon.moves
      .filter(Boolean)
      .map((mv) => calcSingleMove(playerMon, effBenchMon, mv, data, field, 'player', minGrind))
      .filter((m) => m.category !== 'Status');

    const getsOHKOd = pDmgIntoBench.some((m) => m.aiDmg >= hpAfterHaz);
    const gets2HKOd = pDmgIntoBench.some((m) => m.aiDmg * 2 >= hpAfterHaz + passiveRec);
    // RR 4.1 ROM-verified: "resists all" (+17) checks whether ALL damaging moves are resisted or immune!
    const resistsAll = pDmgIntoBench.length > 0 && pDmgIntoBench.every((m) => m.isImmune || m.effectiveness < 1);
    const playerHasPriorityKO = pDmgIntoBench.some((m) => !m.isImmune && m.priority > 0 && m.aiDmg >= hpAfterHaz);

    const wallsYou =
      !resistsAll &&
      !gets2HKOd &&
      (!playerHasPhys || bStats.def > playerBoostedAtk) &&
      (!playerHasSpec || bStats.spd > playerBoostedSpA);

    // Check bench's own attacks (used both for "no usable damaging move = -1" and theoretical score)
    const bDmgIntoPlayer = bMon.moves
      .filter(Boolean)
      .map((mv) => calcSingleMove(effBenchMon, playerMon, mv, data, field, 'boss', minGrind))
      .filter((m) => m.category !== 'Status');
    const hasUsableAttack = bDmgIntoPlayer.some((m) => !m.isImmune && m.maxDmg > 0);

    // Actual v4.1 (with bench damage cache bug: own damage is ALWAYS 0!)
    const actualReasons: { label: string; delta: number }[] = [];
    let actualScore = 0;
    if (!hasUsableAttack && bMon.moves.some(Boolean)) {
      actualReasons.push({ label: 'No usable attack (last resort)', delta: -1 });
      actualScore = -1;
    } else {
      if (outspeeds && !playerHasPriorityKO) actualReasons.push({ label: 'Outspeeds (tie=faster)', delta: 14 });
      if (resistsAll) actualReasons.push({ label: 'Resists/immune to all', delta: 17 });
      else if (wallsYou) actualReasons.push({ label: 'Walls you (Def/SpD>Atk/SpA)', delta: 2 });
      if (gets2HKOd && !getsOHKOd) actualReasons.push({ label: 'You 2HKO', delta: -1 });
      if (getsOHKOd && !outspeeds) actualReasons.push({ label: 'You OHKO (slower)', delta: -39 });
      if (getsOHKOd && outspeeds) actualReasons.push({ label: 'You OHKO (faster, 0 dmg bug)', delta: -15 });
      actualScore = Math.max(0, actualReasons.reduce((s, r) => s + r.delta, 0));
    }

    // Theoretical (without cache bug — counts bench's own attacks!)
    const benchCanKO = bDmgIntoPlayer.some((m) => m.aiSeesKO);
    const benchHasPriorityKO = bDmgIntoPlayer.some((m) => m.aiSeesKO && m.priority > 0);
    const benchHalfHP = !benchCanKO && bDmgIntoPlayer.some((m) => m.aiDmg * 2 >= m.defenderCurHp);
    const hasTrapOrMoxie = ['moxie', 'beast boost', 'chilling neigh', 'grim neigh', 'shadow tag', 'arena trap', 'magnet pull', 'soul-heart'].includes(bAbLow);
    const hasPursuitOrStingerKO = bDmgIntoPlayer.some((m) => m.aiSeesKO && ['pursuit', 'fell stinger'].includes(m.moveName.toLowerCase()));

    const theoReasons: { label: string; delta: number }[] = [];
    if (outspeeds && !playerHasPriorityKO) theoReasons.push({ label: 'Outspeeds', delta: 14 });
    else if (benchHasPriorityKO) theoReasons.push({ label: 'Priority KO (faster)', delta: 14 });
    if (benchCanKO) {
      theoReasons.push({ label: 'Can KO you', delta: 31 });
      if (benchHasPriorityKO) theoReasons.push({ label: 'Priority KO bonus', delta: 8 });
      if (hasTrapOrMoxie) theoReasons.push({ label: 'Moxie/Trap KO', delta: 8 });
      if (hasPursuitOrStingerKO) theoReasons.push({ label: 'Pursuit/Stinger KO', delta: 8 });
    } else if (benchHalfHP) {
      theoReasons.push({ label: 'Deals ≥50% HP', delta: 2 });
    }
    if (resistsAll) theoReasons.push({ label: 'Resists/immune to all', delta: 17 });
    else if (wallsYou) theoReasons.push({ label: 'Walls you', delta: 2 });
    if (gets2HKOd && !getsOHKOd) theoReasons.push({ label: 'You 2HKO', delta: -1 });
    if (getsOHKOd && !outspeeds) theoReasons.push({ label: 'You OHKO (slower)', delta: -39 });
    if (getsOHKOd && outspeeds && !benchCanKO) theoReasons.push({ label: 'You OHKO (faster, no KO)', delta: -15 });
    if (getsOHKOd && outspeeds && benchCanKO) theoReasons.push({ label: 'You OHKO (faster, trades)', delta: -1 });
    const theoreticalScore = Math.max(0, theoReasons.reduce((s, r) => s + r.delta, 0));

    const hasHazardsOnBoss = field.bossSR || field.bossSpikes > 0 || field.bossTSpikes > 0 || field.bossWebs;
    const isRemoval =
      hasHazardsOnBoss &&
      !getsOHKOd &&
      (bMon.moves.some((mv) => ['rapid spin', 'defog', 'mortal spin', 'tidy up'].includes(mv.toLowerCase())) ||
        (field.bossTSpikes > 0 && bTypes.includes('Poison') && isGrounded(bMon, bTypes, field)));

    out.push({
      index: idx,
      mon: bMon,
      actualScore,
      theoreticalScore,
      actualReasons,
      theoreticalReasons: theoReasons,
      hazardDmg: haz,
      outspeeds,
      resistsAll,
      getsOHKOd,
      gets2HKOd,
      removalOverride: isRemoval,
    });
  });

  // Sort by actualScore descending (party order breaks ties later, later slot favored!)
  out.sort((a, b) => b.actualScore - a.actualScore || b.index - a.index);

  // Skip hazard removal override if the top pick already resists everything
  const validTop = out.filter((s) => !s.skipped);
  if (validTop.length > 0 && validTop[0].resistsAll) {
    out.forEach((s) => {
      s.removalOverride = false;
    });
  }

  // Add tie notes
  if (validTop.length >= 2) {
    const topScore = validTop[0].actualScore;
    const tied = validTop.filter((s) => s.actualScore === topScore);
    if (tied.length > 1) {
      tied.forEach((s) => {
        s.tieNote = `Tied (${tied.length}-way coinflip — later party slot favored)`;
      });
    }
  }

  return out;
}

export function analyzeMatchup(
  playerMon: CalcMonSet,
  bossTeam: CalcMonSet[],
  activeBossIdx: number,
  data: AtlasDataset,
  field: FieldState,
  minGrind = true,
): AiAnalysis {
  const bossMon = bossTeam[activeBossIdx];
  const playerTypes = getTypes(playerMon, data);
  const bossTypes = getTypes(bossMon, data);

  const playerSpe = getEffectiveSpeed(
    playerMon, data,
    { tailwind: field.playerTailwind, webs: field.playerWebs },
    field, minGrind, isGrounded(playerMon, playerTypes, field),
    bossMon.ability,
  );
  const bossSpe = getEffectiveSpeed(
    bossMon, data,
    { tailwind: field.bossTailwind, webs: field.bossWebs },
    field, minGrind, isGrounded(bossMon, bossTypes, field),
    playerMon.ability,
  );

  const speedTie = playerSpe === bossSpe;
  // Active AI treats Speed ties as SLOWER than the player!
  const bossMovesFirst = field.isTrickRoom ? bossSpe < playerSpe : bossSpe > playerSpe;

  const playerCalcs = playerMon.moves
    .filter((m) => m && m.trim().length > 0)
    .map((mv) => calcSingleMove(playerMon, bossMon, mv, data, field, 'player', minGrind));
  const bossCalcs = bossMon.moves
    .filter((m) => m && m.trim().length > 0)
    .map((mv) => calcSingleMove(bossMon, playerMon, mv, data, field, 'boss', minGrind));

  const bossStyle = classifyAiStyle(
    bossMon, bossCalcs, bossTeam.length > 1,
    { sr: field.playerSR, spikes: field.playerSpikes, tspikes: field.playerTSpikes, webs: field.playerWebs },
    field.bossAuroraVeil,
  );
  const playerStyle = classifyAiStyle(
    playerMon, playerCalcs, true,
    { sr: field.bossSR, spikes: field.bossSpikes, tspikes: field.bossTSpikes, webs: field.bossWebs },
    field.playerAuroraVeil,
  );

  // Step 1: Predict player's move (AI scores player's moves with same rules)
  const playerMoves = scoreSideMoves(
    playerMon, bossMon, playerCalcs, bossCalcs, playerStyle, data, field,
    !bossMovesFirst,
    { sr: field.bossSR, spikes: field.bossSpikes, tspikes: field.bossTSpikes, webs: field.bossWebs },
    false, null, false,
  );
  const topPlayerMove = playerMoves[0] ?? null;
  const playerPredictedToSwitch = !topPlayerMove || topPlayerMove.score < 0;

  // Step 2: Score boss's moves using predicted player move
  const bossMoves = scoreSideMoves(
    bossMon, playerMon, bossCalcs, playerCalcs, bossStyle, data, field,
    bossMovesFirst,
    { sr: field.playerSR, spikes: field.playerSpikes, tspikes: field.playerTSpikes, webs: field.playerWebs },
    true, topPlayerMove?.calc ?? null, playerPredictedToSwitch,
  );

  // Step 3: Post-KO switch-in scores for ALL benched boss mons
  const switchIns = scoreSwitchIns(bossTeam, activeBossIdx, playerMon, playerCalcs, data, field, minGrind);

  // Step 4: Mid-turn Hard Switch check (75% switch / 25% stay-in in v4.1)
  const hsReasons: string[] = [];
  const validBench = switchIns.filter((s) => !s.skipped && s.actualScore > 0);
  const bossCanKOFirst = bossMoves.some((m) => m.calc.aiSeesKO && (m.calc.priority > 0 || bossMovesFirst));
  const playerThreatensKOFirst = playerCalcs.some((m) => m.aiSeesKO && (m.priority > 0 || !bossMovesFirst));
  const bossHasProtect = bossCalcs.some((m) => PROTECT_MOVES.has(getMoveNameLow(m)));
  const bossHasPivot = bossCalcs.some((m) => PIVOT_MOVES.has(getMoveNameLow(m)) && !m.isImmune);
  const bossHasUsableStatus = bossMoves.some((m) => m.calc.category === 'Status' && m.score >= 0);
  const bossIsBoosted = (bossMon.boosts?.atk ?? 0) >= 2 || (bossMon.boosts?.spa ?? 0) >= 2;
  const playerCurHp = playerCalcs[0]?.defenderCurHp || 0;
  // Weak attacks rule (RR 4.1 / Owakeningowl): best damaging move does < 1/3 of player's current HP (and no Protect/Pivot/Status)
  const bossDmgMoves = bossCalcs.filter((m) => m.category !== 'Status');
  const allBossMovesImmune = bossDmgMoves.length > 0 && bossDmgMoves.every((m) => m.isImmune);
  const allBossMovesWeak =
    bossDmgMoves.length > 0 &&
    !bossHasProtect &&
    !bossHasPivot &&
    !bossHasUsableStatus &&
    bossDmgMoves.every((m) => m.isImmune || (playerCurHp > 0 ? m.maxDmg * 3 < m.defenderCurHp : m.maxPct < 100 / 3));

  if (validBench.length > 0 && topPlayerMove && !bossCanKOFirst && !(bossIsBoosted && !playerThreatensKOFirst)) {
    // Check absorb immunity teammate in switch-in score order (findings.md Rule 4)
    const absorber = validBench.find((s) => {
      const ab = s.mon.ability.toLowerCase().replace(/-/g, ' ');
      const mvType = topPlayerMove.calc.type.toLowerCase();
      return (
        (mvType === 'fire' && (ab === 'flash fire' || ab === 'well baked body')) ||
        (mvType === 'water' && (ab === 'water absorb' || ab === 'storm drain' || ab === 'dry skin')) ||
        (mvType === 'electric' && (ab === 'volt absorb' || ab === 'lightning rod' || ab === 'motor drive')) ||
        (mvType === 'grass' && ab === 'sap sipper') ||
        (mvType === 'ground' && ab === 'earth eater')
      );
    });
    if (absorber) hsReasons.push(`Absorb switch → ${absorber.mon.speciesName} (${absorber.mon.ability})`);
  }
  if (validBench.length > 0 && !bossCanKOFirst && playerThreatensKOFirst && (bossMon.curHpPct ?? 100) > 20) {
    const safeSwitch = validBench.find((s) => !s.getsOHKOd && (s.resistsAll || s.outspeeds));
    if (safeSwitch) {
      const reason = safeSwitch.resistsAll ? 'resists all' : 'survives & outspeeds/ties';
      hsReasons.push(`Predicted OHKO before moving (HP >20% worth saving) → ${safeSwitch.mon.speciesName} ${reason}`);
    }
  }
  if (validBench.length > 0 && !bossCanKOFirst && (allBossMovesImmune || allBossMovesWeak)) {
    const safeWeakSwitch = validBench.find((s) => !s.getsOHKOd && (s.resistsAll || s.outspeeds));
    if (safeWeakSwitch || allBossMovesImmune) {
      hsReasons.push(allBossMovesImmune ? 'All attacking moves blocked/immune' : 'Only weak attacks left (<33% of your HP)');
    }
  }
  if (bossMon.status === 'slp' && validBench.length > 0 && !bossMoves.some((m) => ['sleep talk', 'snore', 'rest'].includes(getMoveNameLow(m.calc)))) {
    hsReasons.push('Asleep (~37% switch check)');
  }
  if (bossMon.ability.toLowerCase() === 'natural cure' && bossMon.status && (bossMon.curHpPct ?? 100) >= 50 && validBench.length > 0) {
    hsReasons.push('Natural Cure (statused ≥50% HP)');
  }
  if (bossMon.ability.toLowerCase() === 'regenerator' && !bossCanKOFirst && (bossMon.curHpPct ?? 100) <= 50 && playerThreatensKOFirst && validBench.length > 0) {
    hsReasons.push('Regenerator (≤50% HP, threatened)');
  }
  const atkDrop = Math.min(bossMon.boosts?.atk ?? 0, bossMon.boosts?.spa ?? 0);
  if (atkDrop <= -3 && validBench.length > 0) {
    hsReasons.push('Attacking stat at -3 or worse');
  }

  return {
    bossStyle,
    playerStyle,
    bossMoves,
    playerMoves,
    predictedPlayerMove: playerPredictedToSwitch ? 'Switch' : topPlayerMove.calc.moveName,
    playerPredictedToSwitch,
    hardSwitch: {
      triggered: hsReasons.length > 0,
      reasons: hsReasons,
      chancePct: hsReasons.length > 0 ? 75 : 0,
    },
    switchIns,
    playerSpe,
    bossSpe,
    bossMovesFirst,
    speedTie,
  };
}
