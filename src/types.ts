export type GameMode = 'easy' | 'default' | 'restricted' | 'hardcore';

export interface PokemonType {
  id: number;
  name: string;
  color: string;
  matchup: number[]; // indexed by defender type ID from data.js
}

export interface MoveEntry {
  id: number;
  name: string;
  power: number;
  type: number;
  accuracy: number;
  pp: number;
  secondaryEffectChance: number;
  priority: number;
  split: number; // 0=Physical, 1=Special, 2=Status
  description: string;
  tm?: string; // e.g. "TM001"
  tmLocation?: string;
  tutorLocations?: { location: string; npc: string; cost: string }[];
  restrictedBanned?: string; // category if banned in Restricted/Hardcore
}

export interface AbilityEntry {
  id: number;
  name: string;
  aliases?: string[];
  description: string;
  restrictedStatus?: 'banned' | 'changed';
  restrictedReplacement?: string;
}

export interface ItemEntry {
  id: number;
  name: string;
  description: string;
  slug?: string;
}

export interface EvolutionLink {
  targetId: number;
  targetName: string;
  methodText: string;
}

export interface SpeciesEntry {
  id: number;
  key: string;
  name: string;
  displayName: string;
  dexId: number;
  form?: string; // "Alola", "Galar", "Hisui", "Paldea", "Sevii", "Mega", etc.
  isSevii: boolean;
  isMega: boolean;
  isRegional: boolean;
  stats: [number, number, number, number, number, number]; // HP, Atk, Def, Spe, SpA, SpD
  bst: number;
  types: number[];
  abilities: { id: number; hidden: boolean; name?: string }[];
  eggGroups: string[];
  heldItems: string[];
  levelupMoves: [number, number][]; // [moveId, level]
  tmMoves: number[]; // move IDs
  tutorMoves: number[]; // move IDs
  eggMoves: number[]; // move IDs
  evolutions: EvolutionLink[];
  preEvoId?: number;
  ancestorId?: number;
  spriteId?: number;
  unobtainable?: boolean;
  follower?: boolean;
}

export interface BossPokemon {
  speciesName: string;
  speciesId?: number;
  level: string;
  nature: string;
  ability: string;
  abilityId?: number;
  item: string;
  moves: string[];
  moveIds: (number | undefined)[];
  baseStats: Record<string, number>;
  evs: Record<string, number>;
  speedStat?: string;
  extraSpeed?: string;
}

export interface BossBattle {
  id: string;
  mode: 'default' | 'hardcore';
  category: string;
  name: string;
  displayName: string;
  subtitle?: string;
  location?: string;
  battleEffect?: string;
  levelCap?: number;
  orderIndex?: number;
  optional?: boolean;
  spoiler: boolean;
  team: BossPokemon[];
}

export interface WildEncounter {
  location: string;
  method: string; // Grass/Cave, Old Rod, Good Rod, Super Rod, Surfing, Safari Zone, Raid Den, Static, Fossil, Trade, Gift, Egg Vendor, Game Corner, Mystery Gift
  time?: 'Day' | 'Night' | 'All';
  pokemon: string;
  speciesId?: number;
  rarity?: string;
  level?: string;
  notes?: string;
  drops?: { item: string; rate: string }[];
  stars?: string;
  code?: string;
}

export interface TmEntry {
  tm: string;
  move: string;
  moveId?: number;
  location: string;
}

export interface TutorEntry {
  location: string;
  npc: string;
  moves: { name: string; moveId?: number; note?: string }[];
  cost?: string;
}

export interface SimpleItemLoc {
  item: string;
  location: string;
  category: string;
  qty?: string;
  note?: string;
}

export interface ShopEntry {
  shop: string;
  items: string[];
}

export interface CarePackage {
  milestone: string;
  items: string[];
}

export interface ItemsGuide {
  tms: TmEntry[];
  tutors: TutorEntry[];
  overworld: SimpleItemLoc[];
  megaStones: SimpleItemLoc[];
  zCrystals: SimpleItemLoc[];
  shops: ShopEntry[];
  carePackages: CarePackage[];
  usefulItems: { heading: string; groups: { label: string; items: string[] }[] }[];
}

export interface WonderEggPool {
  name: string;
  description?: string;
  pokemon: { name: string; speciesId?: number }[];
}

export interface LevelCap {
  id: string;
  milestone: string;
  defaultCap: number;
  hardcoreCap: number;
  easyCap: number;
  bossRef?: string;
}

export interface RestrictionsData {
  generalChanges: string[];
  abilityChanges: { banned: string; replacement: string }[];
  pokemonAbilityChanges?: { target: string; replacement: string }[];
  bannedAbilities: string[];
  bannedMoves: { category: string; moves: string[] }[];
  bannedPokemon: string[];
}

export interface SecretCode {
  code: string;
  place: 'NES Console (Pallet Town)' | 'Mystery Gift (Pokémon Center)';
  description: string;
  category?: string;
}

export interface GuidesData {
  levelCaps: LevelCap[];
  secretCodes: SecretCode[];
  emulators: { platform: string; recommended: string[]; note?: string }[];
  externalLinks: { title: string; url: string; description: string }[];
  evolutionChangesMd: string;
  followerGuideMd: string;
  followers: string[];
  followerItems: { requirement: string; location: string; reward: string; note?: string }[];
  followerNpcs: { pokemon: string; location: string }[];
  changelog41Md: string;
  changelogUpTo40Md: string;
}

export interface AtlasDataset {
  species: SpeciesEntry[];
  speciesById: Record<number, SpeciesEntry>;
  moves: MoveEntry[];
  movesById: Record<number, MoveEntry>;
  abilities: AbilityEntry[];
  abilitiesById: Record<number, AbilityEntry>;
  items: ItemEntry[];
  types: PokemonType[];
  typesById: Record<number, PokemonType>;
  bosses: BossBattle[];
  trainerOrder: { name: string; location: string; levelCap?: number; optional?: boolean; mode: 'default' | 'hardcore' }[];
  locations: WildEncounter[];
  unobtainables: string[];
  itemsGuide: ItemsGuide;
  wonderEggs: { info: string[]; pools: WonderEggPool[] };
  restrictions: RestrictionsData;
  guides: GuidesData;
}

export interface CalcStats {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export interface CalcMonSet {
  id: string;
  nickname?: string;
  speciesName: string;
  speciesId?: number;
  level: number;
  nature: string;
  ability: string;
  item: string;
  gender?: 'M' | 'F';
  moves: string[];
  ivs: CalcStats;
  evs: CalcStats;
  boosts?: Partial<CalcStats>;
  status?: '' | 'brn' | 'par' | 'psn' | 'tox' | 'slp' | 'frz';
  curHpPct?: number;
  source?: 'paste' | 'tracker' | 'manual';
}

