import type {
  AbilityEntry,
  AtlasDataset,
  BossBattle,
  ItemsGuide,
  MoveEntry,
  PokemonType,
  RestrictionsData,
  SpeciesEntry,
  WildEncounter,
} from '../types';

import { compareLocations, matchesLocation } from './utils';

const BASE = import.meta.env.BASE_URL;

let cachedPromise: Promise<AtlasDataset> | null = null;

async function fetchJson<T>(file: string): Promise<T> {
  const res = await fetch(`${BASE}data/${file}`);
  if (!res.ok) throw new Error(`Failed to load ${file}: ${res.status}`);
  return res.json() as Promise<T>;
}

export function loadAtlasData(): Promise<AtlasDataset> {
  if (!cachedPromise) {
    cachedPromise = Promise.all([
      fetchJson<SpeciesEntry[]>('pokedex.json'),
      fetchJson<MoveEntry[]>('moves.json'),
      fetchJson<AbilityEntry[]>('abilities.json'),
      fetchJson<{ id: number; name: string; description: string; slug?: string }[]>('items.json'),
      fetchJson<PokemonType[]>('types.json'),
      fetchJson<{ bosses: BossBattle[]; trainerOrder: AtlasDataset['trainerOrder'] }>('bosses.json'),
      fetchJson<{ encounters: WildEncounter[]; unobtainables: string[] }>('locations.json'),
      fetchJson<ItemsGuide>('items_guide.json'),
      fetchJson<AtlasDataset['wonderEggs']>('wonder_eggs.json'),
      fetchJson<RestrictionsData>('restrictions.json'),
      fetchJson<AtlasDataset['guides']>('guides.json'),
    ]).then(
      ([
        species,
        moves,
        abilities,
        items,
        types,
        bossData,
        locData,
        itemsGuide,
        wonderEggs,
        restrictions,
        guides,
      ]) => {
        const speciesById: Record<number, SpeciesEntry> = {};
        for (const s of species) speciesById[s.id] = s;
        const movesById: Record<number, MoveEntry> = {};
        for (const m of moves) movesById[m.id] = m;
        const abilitiesById: Record<number, AbilityEntry> = {};
        for (const a of abilities) abilitiesById[a.id] = a;
        const typesById: Record<number, PokemonType> = {};
        for (const t of types) typesById[t.id] = t;

        return {
          species,
          speciesById,
          moves,
          movesById,
          abilities,
          abilitiesById,
          items,
          types,
          typesById,
          bosses: bossData.bosses,
          trainerOrder: bossData.trainerOrder,
          locations: locData.encounters,
          unobtainables: locData.unobtainables,
          itemsGuide,
          wonderEggs,
          restrictions,
          guides,
        };
      },
    );
  }
  return cachedPromise;
}

export interface CrossRefs {
  encountersBySpecies: Map<number, WildEncounter[]>;
  eggsBySpecies: Map<number, string[]>;
  bossesBySpecies: Map<number, { boss: BossBattle; mon: BossBattle['team'][number] }[]>;
  locationsList: {
    name: string;
    encounters: WildEncounter[];
    methods: string[];
    tmCount: number;
    itemCount: number;
    tutorCount: number;
  }[];
  learnersByMove: Map<number, { level: [number, number][]; tm: number[]; tutor: number[]; egg: number[] }>;
  bossesByMove: Map<number, { boss: BossBattle; speciesName: string; speciesId?: number }[]>;
  speciesByAbility: Map<number, { normal: number[]; hidden: number[] }>;
  bossesByAbility: Map<number, { boss: BossBattle; speciesName: string; speciesId?: number }[]>;
  bossesByItem: Map<string, { boss: BossBattle; speciesName: string; speciesId?: number }[]>;
}

let cachedRefs: WeakMap<AtlasDataset, CrossRefs> = new WeakMap();

export function getCrossRefs(data: AtlasDataset): CrossRefs {
  const existing = cachedRefs.get(data);
  if (existing) return existing;

  const encountersBySpecies = new Map<number, WildEncounter[]>();
  const locMap = new Map<string, WildEncounter[]>();
  for (const enc of data.locations) {
    if (enc.speciesId != null) {
      let arr = encountersBySpecies.get(enc.speciesId);
      if (!arr) encountersBySpecies.set(enc.speciesId, (arr = []));
      arr.push(enc);
    }
    let larr = locMap.get(enc.location);
    if (!larr) locMap.set(enc.location, (larr = []));
    larr.push(enc);
  }

  const eggsBySpecies = new Map<number, string[]>();
  for (const pool of data.wonderEggs.pools) {
    for (const p of pool.pokemon) {
      if (p.speciesId != null) {
        let arr = eggsBySpecies.get(p.speciesId);
        if (!arr) eggsBySpecies.set(p.speciesId, (arr = []));
        if (!arr.includes(pool.name)) arr.push(pool.name);
      }
    }
  }

  const bossesBySpecies = new Map<number, { boss: BossBattle; mon: BossBattle['team'][number] }[]>();
  const bossesByMove = new Map<number, { boss: BossBattle; speciesName: string; speciesId?: number }[]>();
  const bossesByAbility = new Map<number, { boss: BossBattle; speciesName: string; speciesId?: number }[]>();
  const bossesByItem = new Map<string, { boss: BossBattle; speciesName: string; speciesId?: number }[]>();

  for (const boss of data.bosses) {
    for (const mon of boss.team) {
      if (mon.speciesId != null) {
        let arr = bossesBySpecies.get(mon.speciesId);
        if (!arr) bossesBySpecies.set(mon.speciesId, (arr = []));
        arr.push({ boss, mon });
      }
      for (const mid of mon.moveIds) {
        if (mid != null) {
          let arr = bossesByMove.get(mid);
          if (!arr) bossesByMove.set(mid, (arr = []));
          arr.push({ boss, speciesName: mon.speciesName, speciesId: mon.speciesId });
        }
      }
      if (mon.abilityId != null) {
        let arr = bossesByAbility.get(mon.abilityId);
        if (!arr) bossesByAbility.set(mon.abilityId, (arr = []));
        arr.push({ boss, speciesName: mon.speciesName, speciesId: mon.speciesId });
      }
      if (mon.item) {
        const key = mon.item.toLowerCase().replace(/\s+x\d+$/i, '').trim();
        let arr = bossesByItem.get(key);
        if (!arr) bossesByItem.set(key, (arr = []));
        arr.push({ boss, speciesName: mon.speciesName, speciesId: mon.speciesId });
      }
    }
  }

  const learnersByMove = new Map<number, { level: [number, number][]; tm: number[]; tutor: number[]; egg: number[] }>();
  const ensureMove = (mid: number) => {
    let obj = learnersByMove.get(mid);
    if (!obj) {
      obj = { level: [], tm: [], tutor: [], egg: [] };
      learnersByMove.set(mid, obj);
    }
    return obj;
  };
  const speciesByAbility = new Map<number, { normal: number[]; hidden: number[] }>();
  const ensureAb = (aid: number) => {
    let obj = speciesByAbility.get(aid);
    if (!obj) {
      obj = { normal: [], hidden: [] };
      speciesByAbility.set(aid, obj);
    }
    return obj;
  };

  for (const sp of data.species) {
    const seenLvl = new Set<number>();
    for (const [mid, lv] of sp.levelupMoves) {
      if (seenLvl.has(mid)) continue;
      seenLvl.add(mid);
      ensureMove(mid).level.push([sp.id, lv]);
    }
    for (const mid of sp.tmMoves) ensureMove(mid).tm.push(sp.id);
    for (const mid of sp.tutorMoves) ensureMove(mid).tutor.push(sp.id);
    for (const mid of sp.eggMoves) ensureMove(mid).egg.push(sp.id);
    for (const ab of sp.abilities) {
      const bucket = ensureAb(ab.id);
      if (ab.hidden) bucket.hidden.push(sp.id);
      else bucket.normal.push(sp.id);
    }
  }

  const locationsList = Array.from(locMap.entries())
    .map(([name, encounters]) => {
      const tmCount = data.itemsGuide.tms.filter((t) => matchesLocation(t.location, name)).length;
      const itemCount = data.itemsGuide.overworld.filter((i) => matchesLocation(i.location, name)).length;
      const tutorCount = data.itemsGuide.tutors.filter((t) => matchesLocation(t.location, name)).length;
      return {
        name,
        encounters,
        methods: Array.from(new Set(encounters.map((e) => e.method))),
        tmCount,
        itemCount,
        tutorCount,
      };
    })
    .sort((a, b) => compareLocations(a.name, b.name));

  const refs: CrossRefs = {
    encountersBySpecies,
    eggsBySpecies,
    bossesBySpecies,
    locationsList,
    learnersByMove,
    bossesByMove,
    speciesByAbility,
    bossesByAbility,
    bossesByItem,
  };
  cachedRefs.set(data, refs);
  return refs;
}
