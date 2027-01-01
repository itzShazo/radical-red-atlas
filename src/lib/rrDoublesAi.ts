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
 * Radical Red v4.1 Doubles AI Engine
 *
 * Grounded in the ROM-verified docs from senorale/radical-red-battle-ai:
 * - docs/doubles/moves-and-targets.md
 * - docs/doubles/post-ko-switch-in.md
 * - docs/findings.md (D1-D6, S1-S3, rule 14)
 */

export type DoublesRole =
  | 'All-Out Attacker'
  | 'Setup Attacker'
  | 'Trick Room Attacker'
  | 'Trick Room Setter'
  | 'Utility'
  | 'Phazer'
  | 'Team Support';

export type DoublesTargetLabel = 'P1' | 'P2' | 'Both' | 'Self/Ally';

export interface DoublesMoveOption {
  calcP1: MoveCalcResult;
  calcP2?: MoveCalcResult;
  target: DoublesTargetLabel;
  targetSlotIdx?: 0 | 1; // 0 = P1, 1 = P2, undefined = Both/Self
  score: number; // delta from base 100
  rawScore: number; // 100-based
  pickPct: number;
  isTop: boolean;
  reasons: { label: string; delta: number }[];
  hitsPartner?: boolean;
  partnerImmune?: boolean;
  damagePoints?: number;
}

export interface DoublesSlotPlan {
  bossSlotIdx: number;
  mon: CalcMonSet;
  role: DoublesRole;
  spe: number;
  orderRank: 1 | 2; // 1 = faster (chooses first), 2 = slower (sees partner's choice)
  options: DoublesMoveOption[];
  topPick?: DoublesMoveOption;
  speedVsP1: 'faster' | 'tie' | 'slower';
  speedVsP2?: 'faster' | 'tie' | 'slower';
  threatNote?: string;
}

export interface DoublesSwitchBreakdown {
  playerLabel: 'P1' | 'P2';
  playerName: string;
  actualDelta: number;
  theoDelta: number;
  actualReasons: { label: string; delta: number }[];
  theoReasons: { label: string; delta: number }[];
  outspeeds: boolean;
  resistsAll: boolean;
  hasSE: boolean;
}

export interface DoublesSwitchInScore {
  index: number;
  mon: CalcMonSet;
  actualScore: number;
  theoreticalScore: number;
  breakdowns: DoublesSwitchBreakdown[];
  hazardDmg: ReturnType<typeof calcHazardDamage>;
  skipped?: string;
  tieNote?: string;
  removalOverride?: boolean;
}

export interface DoublesAnalysis {
  slotPlans: DoublesSlotPlan[]; // sorted in processing order (faster boss mon first)
  player1Attacks: { vsB1: MoveCalcResult[]; vsB2: MoveCalcResult[]; spe: number };
  player2Attacks?: { vsB1: MoveCalcResult[]; vsB2: MoveCalcResult[]; spe: number };
  switchIns: DoublesSwitchInScore[];
  partnerComboNote?: string;
}

const PROTECT_MOVES = new Set([
  'protect', 'detect', 'spiky shield', 'baneful bunker', "king's shield", 'silk trap', 'obstruct', 'burning bulwark',
]);
const PIVOT_MOVES = new Set([
  'u-turn', 'volt switch', 'flip turn', 'parting shot', 'teleport', 'baton pass', 'chilly reception', 'shed tail',
]);
const PHAZE_MOVES = new Set(['roar', 'whirlwind', 'haze', 'clear smog']);
const SCREEN_MOVES = new Set(['reflect', 'light screen', 'aurora veil']);
const TEAM_SUPPORT_MOVES = new Set([
  'reflect', 'light screen', 'aurora veil', 'tailwind', 'safeguard', 'heal bell', 'aromatherapy',
  'mist', 'lucky chant', 'helping hand',
]);
const SLEEP_MOVES = new Set([
  'spore', 'sleep powder', 'hypnosis', 'lovely kiss', 'dark void', 'sing', 'grass whistle', 'yawn', 'dark hole',
]);
const REDIRECTION_MOVES = new Set(['follow me', 'rage powder']);
const GUARD_MOVES = new Set(['wide guard', 'quick guard', 'mat block']);
const HEAL_PARTNER_MOVES = new Set(['heal pulse', 'pollen puff', 'life dew', 'floral healing']);
const OFFENSIVE_BOOST_MOVES = new Set([
  'swords dance', 'dragon dance', 'calm mind', 'nasty plot', 'bulk up', 'quiver dance', 'shell smash',
  'shift gear', 'belly drum', 'coil', 'work up', 'hone claws', 'tail glow', 'victory dance', 'fillet away',
  'tidy up', 'growth', 'power-up punch', 'no retreat', 'clangorous soul', 'meteor beam',
]);
const SECONDARY_USEFUL_MOVES = new Set([
  'rock slide', 'iron head', 'air slash', 'waterfall', 'icicle crash', 'fake out', 'nuzzle',
  'icy wind', 'snarl', 'electroweb', 'bulldoze', 'rock tomb', 'mud shot', 'low sweep', 'scald',
  'discharge', 'body slam', 'headbutt', 'dark pulse', 'zen headbutt', 'bite', 'crunch', 'thunder wave',
]);

const ABSORB_BY_TYPE: Record<string, string[]> = {
  fire: ['flash fire', 'well baked body'],
  water: ['water absorb', 'storm drain', 'dry skin'],
  electric: ['volt absorb', 'lightning rod', 'motor drive'],
  grass: ['sap sipper'],
  ground: ['earth eater'],
};

function getTypes(mon: CalcMonSet, data: AtlasDataset): string[] {
  const sp = mon.speciesId != null ? data.speciesById[mon.speciesId] : resolveSpeciesByName(mon.speciesName, data);
  return sp ? sp.types.map((t) => getTypeName(t, data)) : ['Normal'];
}

function getMoveNameLow(m: MoveCalcResult): string {
  return m.moveName.toLowerCase();
}

function normAb(s?: string): string {
  return (s || '').toLowerCase().replace(/-/g, ' ').trim();
}

export function classifyDoublesRole(
  mon: CalcMonSet,
  moveCalcs: MoveCalcResult[],
): DoublesRole {
  const names = moveCalcs.map(getMoveNameLow);
  const item = normAb(mon.item);
  const ab = normAb(mon.ability);

  // RR 4.1: Fake Out and Nuzzle do NOT count as attacks for role classification
  const attacks = moveCalcs.filter((m) => m.category !== 'Status' && !['fake out', 'nuzzle'].includes(getMoveNameLow(m)));
  const hasTrickRoom = names.includes('trick room');
  const hasProtect = names.some((n) => PROTECT_MOVES.has(n));
  const hasFakeOut = names.includes('fake out');
  const hasPivot = names.some((n) => PIVOT_MOVES.has(n));
  const hasRedir = names.some((n) => REDIRECTION_MOVES.has(n));
  const hasPhaze = names.some((n) => PHAZE_MOVES.has(n));
  const hasTeamSupport = names.some((n) => TEAM_SUPPORT_MOVES.has(n));
  const boostCount = names.filter((n) => OFFENSIVE_BOOST_MOVES.has(n)).length;

  if (hasTrickRoom && attacks.length <= 1) return 'Trick Room Setter';
  if (hasTrickRoom && attacks.length >= 2) return 'Trick Room Attacker';
  if (item === 'room service' || item === 'iron ball' || item === 'macho brace') return 'Trick Room Attacker';
  if (hasRedir || (hasFakeOut && (ab === 'intimidate' || hasPivot))) return 'Utility';
  if (hasPhaze) {
    if (attacks.length >= 3 || (attacks.length === 2 && hasProtect)) return 'Setup Attacker';
    return 'Phazer';
  }
  if (attacks.length >= 4 || (attacks.length === 3 && hasProtect)) return 'All-Out Attacker';
  // RR 4.1 quirk: Setup Attacker requires EXACTLY 3 (attacks + boosts), or 2 with Protect
  if (attacks.length + boostCount === 3 || (attacks.length + boostCount === 2 && hasProtect)) {
    if (boostCount > 0) return 'Setup Attacker';
  }
  if (hasTeamSupport) return 'Team Support';
  return 'Utility';
}

function isAttackerRole(role: DoublesRole): boolean {
  return role === 'All-Out Attacker' || role === 'Setup Attacker' || role === 'Trick Room Attacker';
}

/** Exact damage-point (0..12) → role ladder bonus (+1..+19) from senorale/radical-red-battle-ai */
function damagePointsToBonus(pts: number, role: DoublesRole): number {
  const p = Math.max(0, Math.min(12, Math.round(pts)));
  if (p < 4) return 0;
  const ladders: Record<DoublesRole, Partial<Record<number, number>>> = {
    'All-Out Attacker': { 4: 9, 5: 10, 6: 11, 7: 12, 8: 13, 9: 14, 10: 16, 11: 17, 12: 19 },
    'Setup Attacker': { 4: 4, 5: 9, 6: 11, 7: 11, 8: 12, 9: 13, 10: 15, 11: 16, 12: 19 },
    'Trick Room Attacker': { 4: 3, 5: 9, 6: 10, 7: 10, 8: 11, 9: 14, 10: 15, 11: 16, 12: 18 },
    'Trick Room Setter': { 4: 0, 5: 1, 6: 2, 7: 2, 8: 3, 9: 4, 10: 5, 11: 6, 12: 18 },
    Utility: { 4: 0, 5: 0, 6: 1, 7: 1, 8: 2, 9: 3, 10: 8, 11: 9, 12: 18 },
    Phazer: { 4: 0, 5: 0, 6: 4, 7: 4, 8: 5, 9: 6, 10: 7, 11: 8, 12: 18 },
    'Team Support': { 4: 0, 5: 0, 6: 0, 7: 0, 8: 1, 9: 2, 10: 7, 11: 9, 12: 16 },
  };
  return ladders[role][p] ?? 0;
}

function fakeOutBonus(role: DoublesRole): number {
  if (role === 'Utility' || role === 'Phazer') return 19;
  if (role === 'Trick Room Setter' || role === 'Trick Room Attacker' || role === 'Team Support') return 17;
  return 15;
}

function isPartnerImmuneToSpread(
  move: MoveCalcResult,
  partner: CalcMonSet | undefined,
  partnerTypes: string[],
  field: FieldState,
): boolean {
  if (!partner) return true;
  if (move.category === 'Status') return true;
  const mvType = move.type.toLowerCase();
  const ab = normAb(partner.ability);
  if (mvType === 'ground' && (!isGrounded(partner, partnerTypes, field) || ab === 'levitate' || ab === 'earth eater')) return true;
  if (mvType === 'electric' && (partnerTypes.includes('Ground') || ABSORB_BY_TYPE.electric.includes(ab))) return true;
  if (mvType === 'water' && ABSORB_BY_TYPE.water.includes(ab)) return true;
  if (mvType === 'fire' && ABSORB_BY_TYPE.fire.includes(ab)) return true;
  if (mvType === 'normal' && partnerTypes.includes('Ghost')) return true;
  if (ab === 'telepathy') return true;
  return false;
}

function isAbsorbBlocked(move: MoveCalcResult, target: CalcMonSet): boolean {
  const ab = normAb(target.ability);
  const mvType = move.type.toLowerCase();
  const absorbers = ABSORB_BY_TYPE[mvType];
  return Boolean(absorbers && absorbers.includes(ab));
}

function getSupportBonus(
  mv: MoveCalcResult,
  role: DoublesRole,
  field: FieldState,
  bossSpe: number,
  foeAvgSpe: number,
  partnerThreatenedBySpread: boolean,
  hasHealthyAlly: boolean,
): { delta: number; label: string } | null {
  const n = getMoveNameLow(mv);
  if (n === 'trick room') {
    if (field.isTrickRoom) return { delta: -20, label: 'TR already up' };
    if (role === 'Trick Room Setter' || role === 'Trick Room Attacker') return { delta: 19, label: 'Trick Room' };
    return { delta: bossSpe < foeAvgSpe ? 11 : -10, label: bossSpe < foeAvgSpe ? 'TR speed control' : 'TR hurts speed' };
  }
  if (n === 'tailwind') {
    if (field.bossTailwind) return { delta: -20, label: 'Tailwind active' };
    if (role === 'Team Support' || role === 'Setup Attacker') return { delta: 18, label: 'Tailwind' };
    if (role === 'Utility') return { delta: 11, label: 'Tailwind' };
    return { delta: 6, label: 'Tailwind' };
  }
  if (n === 'aurora veil') {
    if (field.bossAuroraVeil || field.weather !== 'Snow') return { delta: -20, label: field.weather !== 'Snow' ? 'Needs Snow' : 'Veil active' };
    if (role === 'Team Support') return { delta: 19, label: 'Aurora Veil' };
    return { delta: 15, label: 'Aurora Veil' };
  }
  if (SCREEN_MOVES.has(n)) {
    const active = (n === 'reflect' && field.bossReflect) || (n === 'light screen' && field.bossLightScreen);
    if (active) return { delta: -20, label: 'Screen active' };
    if (role === 'Team Support') return { delta: 15, label: 'Screen' };
    return { delta: 5, label: 'Screen' };
  }
  if (PROTECT_MOVES.has(n)) {
    if (partnerThreatenedBySpread) {
      const b = role === 'Trick Room Attacker' ? 12 : role === 'All-Out Attacker' ? 15 : 14;
      return { delta: b, label: 'Protect vs ally spread' };
    }
    const b = role === 'All-Out Attacker' ? 12 : role === 'Setup Attacker' || role === 'Utility' ? 10 : role === 'Phazer' ? 13 : role === 'Trick Room Setter' ? 7 : 4;
    return { delta: b, label: 'Protect' };
  }
  if (SLEEP_MOVES.has(n)) {
    if (field.terrain === 'Electric' || field.terrain === 'Misty') return { delta: -20, label: `${field.terrain} Terrain` };
    if (role === 'Utility') return { delta: 17, label: 'Sleep (Utility)' };
    return { delta: 8, label: 'Sleep' };
  }
  if (REDIRECTION_MOVES.has(n)) {
    if (!hasHealthyAlly) return { delta: -20, label: 'No ally' };
    return { delta: role === 'Utility' ? 16 : 6, label: 'Redirection' };
  }
  if (GUARD_MOVES.has(n)) {
    const b = role === 'Trick Room Setter' ? 13 : role === 'Utility' || role === 'Team Support' ? 12 : role === 'All-Out Attacker' ? 8 : 3;
    return { delta: b, label: mv.moveName };
  }
  if (n === 'helping hand') {
    if (!hasHealthyAlly) return { delta: -20, label: 'No ally' };
    const b = role === 'Trick Room Setter' ? 15 : role === 'Utility' ? 13 : role === 'Team Support' ? 10 : 1;
    return { delta: b, label: 'Helping Hand' };
  }
  if (HEAL_PARTNER_MOVES.has(n)) {
    if (!hasHealthyAlly) return { delta: -20, label: 'No ally' };
    const b = role === 'Utility' ? 15 : role === 'Team Support' ? 13 : role === 'Trick Room Setter' ? 12 : 7;
    return { delta: b, label: 'Heal partner' };
  }
  if (n === 'will-o-wisp') {
    if (role === 'Utility' || role === 'Team Support') return { delta: 11, label: 'Burn support' };
    return { delta: 6, label: 'Burn' };
  }
  if (n === 'haze' || n === 'clear smog') {
    return { delta: role === 'Phazer' ? 15 : 0, label: 'Haze' };
  }
  if (OFFENSIVE_BOOST_MOVES.has(n) && mv.category === 'Status') {
    if (role === 'Setup Attacker') return { delta: 17, label: 'Setup boost' };
    return { delta: 4, label: 'Setup' };
  }
  if (n === 'stealth rock') {
    return { delta: role === 'Phazer' ? 17 : role === 'Trick Room Attacker' ? 13 : 4, label: 'Stealth Rock' };
  }
  return null;
}

export function scoreDoublesSwitchIns(
  bossTeam: CalcMonSet[],
  activeBossIndices: number[],
  playerActives: CalcMonSet[],
  data: AtlasDataset,
  field: FieldState,
  minGrind = true,
): DoublesSwitchInScore[] {
  const activeSet = new Set(activeBossIndices);
  const dblField: FieldState = { ...field, gameType: 'Doubles' };

  const out: DoublesSwitchInScore[] = [];
  bossTeam.forEach((bMon, idx) => {
    if (activeSet.has(idx)) return;

    const bTypes = getTypes(bMon, data);
    const haz = calcHazardDamage(
      bMon,
      data,
      { sr: field.bossSR, spikes: field.bossSpikes, tspikes: field.bossTSpikes },
      dblField,
      minGrind,
    );

    if (bMon.status === 'slp' || bMon.status === 'frz') {
      out.push({
        index: idx, mon: bMon, actualScore: -1, theoreticalScore: -1, breakdowns: [], hazardDmg: haz,
        skipped: bMon.status === 'slp' ? 'Asleep (skipped)' : 'Frozen (skipped)',
      });
      return;
    }
    if (haz.fainted) {
      out.push({
        index: idx, mon: bMon, actualScore: -1, theoreticalScore: -1, breakdowns: [], hazardDmg: haz,
        skipped: 'Faints to hazards',
      });
      return;
    }

    const bStats = computeMonStats(bMon, data, minGrind);
    const hpAfterHaz = Math.max(1, Math.round((bStats.hp * (bMon.curHpPct ?? 100)) / 100) - haz.dmg);
    const effBenchMon: CalcMonSet = { ...bMon, curHpPct: Math.max(1, (hpAfterHaz / bStats.hp) * 100) };

    const breakdowns: DoublesSwitchBreakdown[] = [];
    let actualTotal = 0;
    let theoTotal = 0;
    let anySE = false;

    playerActives.forEach((pMon, pi) => {
      const pTypes = getTypes(pMon, data);
      const pStats = computeMonStats(pMon, data, minGrind);
      const pSpe = getEffectiveSpeed(
        pMon, data,
        { tailwind: field.playerTailwind, webs: field.playerWebs },
        dblField, minGrind, isGrounded(pMon, pTypes, dblField),
        bMon.ability,
      );
      const bSpe = getEffectiveSpeed(
        bMon, data,
        { tailwind: field.bossTailwind, webs: field.bossWebs },
        dblField, minGrind, isGrounded(bMon, bTypes, dblField),
        pMon.ability,
      );
      const outspeeds = field.isTrickRoom ? bSpe <= pSpe : bSpe >= pSpe;

      // Doubles post-KO defense uses TYPE CHART ONLY while player has >1 mon (senorale S1 [VERIFIED])
      const pMoves = pMon.moves
        .filter(Boolean)
        .map((mv) => calcSingleMove(pMon, effBenchMon, mv, data, dblField, 'player', minGrind))
        .filter((m) => m.category !== 'Status');

      const hasPhys = pMoves.some((m) => m.category === 'Physical' && !m.isImmune);
      const hasSpec = pMoves.some((m) => m.category === 'Special' && !m.isImmune);
      const pBoostedAtk = Math.floor(pStats.atk * (Math.max(0, pMon.boosts?.atk ?? 0) + 2) / 2);
      const pBoostedSpA = Math.floor(pStats.spa * (Math.max(0, pMon.boosts?.spa ?? 0) + 2) / 2);

      const hasSE = pMoves.some((m) => !m.isImmune && m.effectiveness >= 2);
      if (hasSE) anySE = true;
      const resistsAll = pMoves.length > 0 && pMoves.every((m) => m.isImmune || m.effectiveness < 1);
      const walls =
        !resistsAll &&
        !hasSE &&
        (!hasPhys || bStats.def > pBoostedAtk) &&
        (!hasSpec || bStats.spd > pBoostedSpA);

      const actualReasons: { label: string; delta: number }[] = [];
      if (outspeeds) actualReasons.push({ label: 'Outspeeds (tie=faster)', delta: 14 });
      if (hasSE) actualReasons.push({ label: 'SE move vs switch-in', delta: -1 });
      else if (resistsAll) actualReasons.push({ label: 'Resists/immune all', delta: 17 });
      else if (walls) actualReasons.push({ label: 'Walls you', delta: 2 });
      const actualDelta = actualReasons.reduce((s, r) => s + r.delta, 0);
      actualTotal = Math.max(0, actualTotal + actualDelta);

      // Theoretical (without cache bug — counts bench's own attacks!)
      const bMoves = bMon.moves
        .filter(Boolean)
        .map((mv) => calcSingleMove(effBenchMon, pMon, mv, data, dblField, 'boss', minGrind))
        .filter((m) => m.category !== 'Status');
      const benchCanKO = bMoves.some((m) => m.aiSeesKO);
      const benchPrioKO = bMoves.some((m) => m.aiSeesKO && m.priority > 0);
      const benchHalf = !benchCanKO && bMoves.some((m) => m.aiDmg * 2 >= m.defenderCurHp);

      const theoReasons: { label: string; delta: number }[] = [...actualReasons];
      if (benchCanKO) {
        theoReasons.push({ label: 'Can KO', delta: 31 });
        if (benchPrioKO) theoReasons.push({ label: 'Priority KO', delta: 8 });
      } else if (benchHalf) {
        theoReasons.push({ label: '≥50% dmg', delta: 2 });
      }
      const theoDelta = theoReasons.reduce((s, r) => s + r.delta, 0);
      theoTotal = Math.max(0, theoTotal + theoDelta);

      breakdowns.push({
        playerLabel: pi === 0 ? 'P1' : 'P2',
        playerName: pMon.speciesName,
        actualDelta,
        theoDelta,
        actualReasons,
        theoReasons,
        outspeeds,
        resistsAll,
        hasSE,
      });
    });

    const hasHazardsOnBoss = field.bossSR || field.bossSpikes > 0 || field.bossTSpikes > 0 || field.bossWebs;
    const isRemoval =
      hasHazardsOnBoss &&
      !anySE &&
      (bMon.moves.some((mv) => ['rapid spin', 'defog', 'mortal spin', 'tidy up'].includes(mv.toLowerCase())) ||
        (field.bossTSpikes > 0 && bTypes.includes('Poison') && isGrounded(bMon, bTypes, dblField)));

    out.push({
      index: idx,
      mon: bMon,
      actualScore: actualTotal,
      theoreticalScore: theoTotal,
      breakdowns,
      hazardDmg: haz,
      removalOverride: isRemoval,
    });
  });

  out.sort((a, b) => b.actualScore - a.actualScore || b.index - a.index);

  const validTop = out.filter((s) => !s.skipped);
  if (validTop.length > 0 && validTop[0].breakdowns.every((b) => b.resistsAll)) {
    out.forEach((s) => {
      s.removalOverride = false;
    });
  }
  if (validTop.length >= 2) {
    const topScore = validTop[0].actualScore;
    const tied = validTop.filter((s) => s.actualScore === topScore);
    if (tied.length > 1) {
      tied.forEach((s) => {
        s.tieNote = `Tied (${tied.length}-way coinflip — later slot favored)`;
      });
    }
  }
  return out;
}

export function analyzeDoublesMatchup(
  player1: CalcMonSet,
  player2: CalcMonSet | undefined,
  bossTeam: CalcMonSet[],
  bossSlot1Idx: number,
  bossSlot2Idx: number | undefined,
  data: AtlasDataset,
  field: FieldState,
  minGrind = true,
  slotOpts?: { p1HelpingHand?: boolean; p2HelpingHand?: boolean; p1FriendGuard?: boolean; p2FriendGuard?: boolean },
): DoublesAnalysis {
  const dblField: FieldState = { ...field, gameType: 'Doubles' };
  const playerActives = [player1, ...(player2 ? [player2] : [])];
  const bossSlotIndices = [bossSlot1Idx, ...(bossSlot2Idx != null && bossSlot2Idx !== bossSlot1Idx ? [bossSlot2Idx] : [])];

  const p1Types = getTypes(player1, data);
  const p2Types = player2 ? getTypes(player2, data) : [];
  const b1Mon = bossTeam[bossSlot1Idx];
  const b2Mon = bossSlot2Idx != null && bossSlot2Idx !== bossSlot1Idx ? bossTeam[bossSlot2Idx] : undefined;

  const p1Spe = getEffectiveSpeed(player1, data, { tailwind: field.playerTailwind, webs: field.playerWebs }, dblField, minGrind, isGrounded(player1, p1Types, dblField), b1Mon?.ability);
  const p2Spe = player2 ? getEffectiveSpeed(player2, data, { tailwind: field.playerTailwind, webs: field.playerWebs }, dblField, minGrind, isGrounded(player2, p2Types, dblField), b1Mon?.ability) : 0;

  const p1DefOpts = { isFriendGuard: slotOpts?.p1FriendGuard ?? field.playerFriendGuard };
  const p2DefOpts = { isFriendGuard: slotOpts?.p2FriendGuard ?? field.playerFriendGuard };
  const p1AtkOpts = { isHelpingHand: slotOpts?.p1HelpingHand ?? field.playerHelpingHand, isFriendGuard: field.bossFriendGuard };
  const p2AtkOpts = { isHelpingHand: slotOpts?.p2HelpingHand ?? field.playerHelpingHand, isFriendGuard: field.bossFriendGuard };

  const player1Attacks = {
    vsB1: player1.moves.filter(Boolean).map((mv) => calcSingleMove(player1, b1Mon, mv, data, dblField, 'player', minGrind, p1AtkOpts)),
    vsB2: b2Mon ? player1.moves.filter(Boolean).map((mv) => calcSingleMove(player1, b2Mon, mv, data, dblField, 'player', minGrind, p1AtkOpts)) : [],
    spe: p1Spe,
  };
  const player2Attacks = player2
    ? {
        vsB1: player2.moves.filter(Boolean).map((mv) => calcSingleMove(player2, b1Mon, mv, data, dblField, 'player', minGrind, p2AtkOpts)),
        vsB2: b2Mon ? player2.moves.filter(Boolean).map((mv) => calcSingleMove(player2, b2Mon, mv, data, dblField, 'player', minGrind, p2AtkOpts)) : [],
        spe: p2Spe,
      }
    : undefined;

  // Order boss slots by effective Speed (faster chooses first — D1)
  const bossEntries = bossSlotIndices.map((sIdx) => {
    const mon = bossTeam[sIdx];
    const bTypes = getTypes(mon, data);
    const spe = getEffectiveSpeed(mon, data, { tailwind: field.bossTailwind, webs: field.bossWebs }, dblField, minGrind, isGrounded(mon, bTypes, dblField), player1.ability);
    return { sIdx, mon, types: bTypes, spe };
  });
  bossEntries.sort((a, b) => (field.isTrickRoom ? a.spe - b.spe : b.spe - a.spe));

  // Track faster partner's planned action for coordination (D1, D3, D5)
  const partnerKoTarget: Set<0 | 1> = new Set();
  const partnerFakeOutTarget: Set<0 | 1> = new Set();
  const partnerChipDmgOnTarget: [number, number] = [0, 0];
  let partnerUsesAllAdjacentMove = false;
  let partnerComboNote: string | undefined;

  const slotPlans: DoublesSlotPlan[] = bossEntries.map((entry, rankIdx) => {
    const { sIdx, mon, spe } = entry;
    const partnerEntry = bossEntries.find((e) => e.sIdx !== sIdx);
    const hasHealthyAlly = Boolean(partnerEntry);

    const calcsP1 = mon.moves
      .filter(Boolean)
      .map((mv) => calcSingleMove(mon, player1, mv, data, dblField, 'boss', minGrind, p1DefOpts));
    const calcsP2 = player2
      ? mon.moves
          .filter(Boolean)
          .map((mv) => calcSingleMove(mon, player2, mv, data, dblField, 'boss', minGrind, p2DefOpts))
      : [];

    const role = classifyDoublesRole(mon, calcsP1);
    const attackerRole = isAttackerRole(role);

    const p1CanKOThis = (sIdx === bossSlot1Idx ? player1Attacks.vsB1 : player1Attacks.vsB2).some((m) => m.aiSeesKO);
    const p2CanKOThis = player2Attacks ? (sIdx === bossSlot1Idx ? player2Attacks.vsB1 : player2Attacks.vsB2).some((m) => m.aiSeesKO) : false;

    const foeAvgSpe = player2 ? (p1Spe + p2Spe) / 2 : p1Spe;
    const speedVsP1: DoublesSlotPlan['speedVsP1'] = spe === p1Spe ? 'tie' : (field.isTrickRoom ? spe < p1Spe : spe > p1Spe) ? 'faster' : 'slower';
    const speedVsP2: DoublesSlotPlan['speedVsP2'] = player2 ? (spe === p2Spe ? 'tie' : (field.isTrickRoom ? spe < p2Spe : spe > p2Spe) ? 'faster' : 'slower') : undefined;

    // Identify single strongest non-spread damaging move per target (for +1 bonus)
    let bestDmgP1 = 0;
    let bestDmgP2 = 0;
    calcsP1.forEach((m) => { if (m.category !== 'Status' && !m.isImmune && m.aiDmg > bestDmgP1) bestDmgP1 = m.aiDmg; });
    calcsP2.forEach((m) => { if (m.category !== 'Status' && !m.isImmune && m.aiDmg > bestDmgP2) bestDmgP2 = m.aiDmg; });

    const scoreDmgPts = (m: MoveCalcResult, foeSlot: 0 | 1, bestOnFoe: number): number => {
      if (m.category === 'Status' || m.isImmune || m.aiDmg <= 0) return 0;
      if (partnerKoTarget.has(foeSlot)) return 0; // partner already KOs this target
      const koWithPartner = m.aiDmg + partnerChipDmgOnTarget[foeSlot] >= m.defenderCurHp;
      let pts = 4;
      if (m.aiSeesKO || koWithPartner) {
        pts += 2;
      } else {
        const bothUp = Boolean(player2);
        const hasUsefulSec = SECONDARY_USEFUL_MOVES.has(getMoveNameLow(m));
        if (bothUp && !hasUsefulSec && m.maxDmg * 4 < m.defenderMaxHp) pts = 1;
        else if (bothUp && !hasUsefulSec && m.maxDmg * 3 < m.defenderMaxHp) pts = 2;
        else if (m.aiDmg === bestOnFoe && bestOnFoe > 0) pts += 1;
      }
      return pts;
    };

    const options: DoublesMoveOption[] = [];

    calcsP1.forEach((m1, mi) => {
      const m2 = calcsP2[mi];
      const n = getMoveNameLow(m1);

      // Status / support moves compete on the same role ladder
      if (m1.category === 'Status') {
        const sup = getSupportBonus(m1, role, dblField, spe, foeAvgSpe, partnerUsesAllAdjacentMove, hasHealthyAlly);
        const delta = sup?.delta ?? 0;
        const reasons = sup ? [{ label: sup.label, delta }] : [];
        const isSelf = ['trick room', 'tailwind', 'aurora veil', 'reflect', 'light screen', 'helping hand', 'wide guard', 'quick guard', 'mat block', 'stealth rock', 'haze'].includes(n) || PROTECT_MOVES.has(n) || OFFENSIVE_BOOST_MOVES.has(n) || HEAL_PARTNER_MOVES.has(n);
        options.push({
          calcP1: m1,
          calcP2: m2,
          target: isSelf ? 'Self/Ally' : 'P1',
          targetSlotIdx: isSelf ? undefined : 0,
          score: delta,
          rawScore: 100 + delta,
          pickPct: 0,
          isTop: false,
          reasons,
        });
        return;
      }

      // Fake Out (RR 4.1 D5 [TESTED])
      if (n === 'fake out') {
        if (!field.isTurnOne) {
          options.push({
            calcP1: m1, calcP2: m2, target: 'P1', targetSlotIdx: 0, score: -20, rawScore: 80, pickPct: 0, isTop: false,
            reasons: [{ label: 'Not turn 1', delta: -20 }],
          });
          return;
        }
        const foBase = fakeOutBonus(role);
        if (!partnerFakeOutTarget.has(0) && !partnerKoTarget.has(0)) {
          const pen = player2 && !p1CanKOThis && p2CanKOThis ? -1 : 0;
          const sc = m1.isImmune ? (isAbsorbBlocked(m1, player1) ? -40 : -30) : foBase + pen;
          options.push({
            calcP1: m1, calcP2: m2, target: 'P1', targetSlotIdx: 0, score: sc, rawScore: 100 + sc, pickPct: 0, isTop: false,
            reasons: m1.isImmune ? [{ label: m1.immunityReason || 'Immune', delta: sc }] : [{ label: `Turn 1 Fake Out (${role})`, delta: foBase }, ...(pen ? [{ label: 'Less threatening foe', delta: pen }] : [])],
          });
        }
        if (m2 && !partnerFakeOutTarget.has(1) && !partnerKoTarget.has(1)) {
          const pen = !p2CanKOThis && p1CanKOThis ? -1 : 0;
          const sc = m2.isImmune ? (isAbsorbBlocked(m2, player2!) ? -40 : -30) : foBase + pen;
          options.push({
            calcP1: m1, calcP2: m2, target: 'P2', targetSlotIdx: 1, score: sc, rawScore: 100 + sc, pickPct: 0, isTop: false,
            reasons: m2.isImmune ? [{ label: m2.immunityReason || 'Immune', delta: sc }] : [{ label: `Turn 1 Fake Out (${role})`, delta: foBase }, ...(pen ? [{ label: 'Less threatening foe', delta: pen }] : [])],
          });
        }
        return;
      }

      // Spread moves (hit BOTH player slots, optionally partner)
      if (m1.isSpread && m2) {
        const allyImm = m1.hitsAlly ? isPartnerImmuneToSpread(m1, partnerEntry?.mon, partnerEntry?.types || [], dblField) : true;
        const p1Pts = scoreDmgPts(m1, 0, bestDmgP1);
        const p2Pts = scoreDmgPts(m2, 1, bestDmgP2);
        const allyPen = m1.hitsAlly && !allyImm ? -3 : 0;
        const totalPts = p1Pts + p2Pts + allyPen;
        const bonus = damagePointsToBonus(totalPts, role);
        const bothImmune = m1.isImmune && m2.isImmune;
        const score = bothImmune ? -30 : bonus;
        const reasons: { label: string; delta: number }[] = [];
        if (bothImmune) {
          reasons.push({ label: 'Immune (both)', delta: -30 });
        } else {
          reasons.push({ label: `Spread (${p1Pts}+${p2Pts}${allyPen ? allyPen : ''} pts)`, delta: bonus });
          if (m1.hitsAlly && !allyImm) reasons.push({ label: 'Hits partner (-3 pts)', delta: 0 });
          if (m1.hitsAlly && allyImm && partnerEntry) reasons.push({ label: 'Partner immune', delta: 0 });
        }
        options.push({
          calcP1: m1,
          calcP2: m2,
          target: 'Both',
          targetSlotIdx: undefined,
          score,
          rawScore: 100 + score,
          pickPct: 0,
          isTop: false,
          reasons,
          hitsPartner: Boolean(m1.hitsAlly && partnerEntry),
          partnerImmune: allyImm,
          damagePoints: totalPts,
        });
        return;
      }

      // Single-target attacks scored separately against P1 and P2
      const addSingle = (mv: MoveCalcResult, foe: CalcMonSet, slotIdx: 0 | 1, bestDmg: number) => {
        if (mv.isImmune) {
          const pen = isAbsorbBlocked(mv, foe) ? -40 : -30;
          options.push({
            calcP1: m1, calcP2: m2, target: slotIdx === 0 ? 'P1' : 'P2', targetSlotIdx: slotIdx,
            score: pen, rawScore: 100 + pen, pickPct: 0, isTop: false,
            reasons: [{ label: mv.immunityReason || 'Immune (2× pen)', delta: pen }],
          });
          return;
        }
        const pts = scoreDmgPts(mv, slotIdx, bestDmg);
        const bonus = damagePointsToBonus(pts, role);
        const koCombined = partnerChipDmgOnTarget[slotIdx] > 0 && mv.aiDmg + partnerChipDmgOnTarget[slotIdx] >= mv.defenderCurHp;
        const reasons: { label: string; delta: number }[] = [];
        if (partnerKoTarget.has(slotIdx)) {
          reasons.push({ label: 'Partner already KOs', delta: 0 });
        } else if (pts > 0) {
          reasons.push({ label: `${pts} pts${koCombined ? ' (combo KO)' : ''}`, delta: bonus });
        }
        options.push({
          calcP1: m1, calcP2: m2, target: slotIdx === 0 ? 'P1' : 'P2', targetSlotIdx: slotIdx,
          score: bonus, rawScore: 100 + bonus, pickPct: 0, isTop: false,
          reasons,
          damagePoints: pts,
        });
      };

      addSingle(m1, player1, 0, bestDmgP1);
      if (m2 && player2) addSingle(m2, player2, 1, bestDmgP2);
    });

    // RR 4.1 Step 2: Only ONE best damaging move per target keeps its damage bonus!
    for (const tgt of ['P1', 'P2', 'Both'] as DoublesTargetLabel[]) {
      const dmgOpts = options.filter((o) => o.target === tgt && o.calcP1.category !== 'Status' && o.score > 0 && getMoveNameLow(o.calcP1) !== 'fake out');
      if (dmgOpts.length <= 1) continue;
      const best = Math.max(...dmgOpts.map((o) => o.score));
      const tiedBest = dmgOpts.filter((o) => o.score === best);
      // Keep best(s) at their bonus; drop non-best damaging moves to 0 (base 100)
      dmgOpts.forEach((o) => {
        if (!tiedBest.includes(o)) {
          o.score = 0;
          o.rawScore = 100;
          o.reasons = [{ label: 'Not best move for target', delta: 0 }];
        }
      });
    }

    // Determine pick % and target tie-breaking (Step 4, D6 [TESTED])
    if (options.length > 0) {
      const maxScore = Math.max(...options.map((o) => o.score));
      const tops = options.filter((o) => o.score === maxScore);
      if (tops.length === 1) {
        tops[0].pickPct = 100;
        tops[0].isTop = true;
      } else if (attackerRole && tops.every((o) => o.target === 'P1' || o.target === 'P2') && tops.some((o) => o.target === 'P1') && tops.some((o) => o.target === 'P2')) {
        // Attacker tie-break: 1) More KOs (incl. partner chip), 2) Threatening foe (can KO this AI mon), 3) 25% higher % roll
        const p1Top = tops.find((o) => o.target === 'P1')!;
        const p2Top = tops.find((o) => o.target === 'P2')!;
        const ko1 = p1Top.calcP1.aiSeesKO || (p1Top.calcP1.aiDmg + partnerChipDmgOnTarget[0] >= p1Top.calcP1.defenderCurHp);
        const ko2 = Boolean(p2Top.calcP2 && (p2Top.calcP2.aiSeesKO || (p2Top.calcP2.aiDmg + partnerChipDmgOnTarget[1] >= p2Top.calcP2.defenderCurHp)));
        const pct1 = p1Top.calcP1.aiPct;
        const pct2 = p2Top.calcP2?.aiPct ?? 0;

        if (ko1 !== ko2) {
          const winner = ko1 ? p1Top : p2Top;
          winner.pickPct = 100;
          winner.isTop = true;
        } else if (pct1 >= 50 && pct2 >= 50 && p1CanKOThis !== p2CanKOThis) {
          const winner = p1CanKOThis ? p1Top : p2Top;
          winner.pickPct = 100;
          winner.isTop = true;
        } else if (pct1 !== pct2) {
          // 25% roll picks higher %, else 50/50 → 62.5% / 37.5%!
          const p1Favored = pct1 > pct2;
          tops.forEach((o) => {
            if (o.target === (p1Favored ? 'P1' : 'P2')) {
              o.pickPct = Math.round(62.5 / tops.filter((x) => x.target === o.target).length);
              o.isTop = true;
            } else {
              o.pickPct = Math.round(37.5 / tops.filter((x) => x.target === o.target).length);
            }
          });
        } else {
          tops.forEach((o) => {
            o.pickPct = Math.round(100 / tops.length);
            o.isTop = true;
          });
        }
      } else {
        tops.forEach((o) => {
          o.pickPct = Math.round(100 / tops.length);
          o.isTop = true;
        });
      }
    }

    options.sort((a, b) => b.pickPct - a.pickPct || b.score - a.score || b.calcP1.maxDmg - a.calcP1.maxDmg);
    const topPick = options[0];

    // Record faster partner's choice for the slower partner (D1, D3, D5)
    if (rankIdx === 0 && topPick) {
      if (getMoveNameLow(topPick.calcP1) === 'fake out' && topPick.targetSlotIdx != null) {
        partnerFakeOutTarget.add(topPick.targetSlotIdx);
      }
      if (topPick.hitsPartner && !topPick.partnerImmune) {
        partnerUsesAllAdjacentMove = true;
      }
      if (topPick.target === 'Both' && topPick.calcP1.aiSeesKO && topPick.calcP2?.aiSeesKO) {
        partnerKoTarget.add(0);
        partnerKoTarget.add(1);
        partnerComboNote = `${mon.speciesName} threatens double-KO with ${topPick.calcP1.moveName}`;
      } else if (topPick.targetSlotIdx != null) {
        const mv = topPick.targetSlotIdx === 0 ? topPick.calcP1 : topPick.calcP2;
        if (mv && mv.category !== 'Status' && !mv.isImmune) {
          partnerChipDmgOnTarget[topPick.targetSlotIdx] += mv.aiDmg;
          if (mv.aiSeesKO) {
            partnerKoTarget.add(topPick.targetSlotIdx);
            partnerComboNote = `${mon.speciesName} picks ${mv.moveName} → ${topPick.targetSlotIdx === 0 ? player1.speciesName : player2?.speciesName} (KO); slower ally shifts target`;
          }
        }
      }
    }

    const threats: string[] = [];
    if (p1CanKOThis) threats.push(`${player1.speciesName} KOs`);
    if (p2CanKOThis && player2) threats.push(`${player2.speciesName} KOs`);

    return {
      bossSlotIdx: sIdx,
      mon,
      role,
      spe,
      orderRank: (rankIdx === 0 ? 1 : 2) as 1 | 2,
      options,
      topPick,
      speedVsP1,
      speedVsP2,
      threatNote: threats.length ? threats.join(' · ') : undefined,
    };
  });

  const switchIns = scoreDoublesSwitchIns(bossTeam, bossSlotIndices, playerActives, data, dblField, minGrind);

  return {
    slotPlans,
    player1Attacks,
    player2Attacks,
    switchIns,
    partnerComboNote,
  };
}
