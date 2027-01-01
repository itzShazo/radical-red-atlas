import type { AtlasDataset, CalcMonSet, CalcStats } from '../types';
import { normalizeText } from './utils';

export const NATURES = [
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty',
  'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive',
  'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
] as const;

export const DEFAULT_IVS: CalcStats = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
export const DEFAULT_EVS: CalcStats = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };

const STAT_KEY_MAP: Record<string, keyof CalcStats> = {
  hp: 'hp',
  atk: 'atk',
  at: 'atk',
  attack: 'atk',
  def: 'def',
  df: 'def',
  defense: 'def',
  spa: 'spa',
  sa: 'spa',
  spatk: 'spa',
  'sp.atk': 'spa',
  spd: 'spd',
  sd: 'spd',
  spdef: 'spd',
  'sp.def': 'spd',
  spe: 'spe',
  sp: 'spe',
  speed: 'spe',
};

const REVERSE_FORM_ALIASES: Record<string, string> = {
  'alola': 'Alola',
  'alolan': 'Alola',
  'galar': 'Galar',
  'galarian': 'Galar',
  'hisui': 'Hisui',
  'hisuian': 'Hisui',
  'paldea': 'Paldea',
  'paldean': 'Paldea',
  'sevii': 'Sevii',
  'seviian': 'Sevii',
};

const MOVE_INPUT_ALIASES: Record<string, string> = {
  'draining kiss': 'Drain Kiss',
  'disarming voice': 'Disarm Cry',
  'supercell slam': 'Soupercell Slam',
  'pow-up punch': 'Power-Up Punch',
  'pow up punch': 'Power-Up Punch',
  'w-o-w': 'Will-O-Wisp',
  't-wave': 'Thunder Wave',
  'eq': 'Earthquake',
  'cc': 'Close Combat',
  'sd': 'Swords Dance',
  'dd': 'Dragon Dance',
  'sr': 'Stealth Rock',
  'u turn': 'U-turn',
  'volt switch': 'Volt Switch',
  'high horsepower': 'High Horsepower',
};

function makeId(): string {
  return `mon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function resolveSpeciesByName(name: string, data: AtlasDataset) {
  const raw = name.trim();
  if (!raw) return undefined;
  const norm = normalizeText(raw);

  // Direct key/displayName/name match
  const exact = data.species.find(
    (s) =>
      normalizeText(s.key) === norm ||
      normalizeText(s.displayName) === norm ||
      normalizeText(s.name) === norm,
  );
  if (exact) return exact;

  // Handle "-A", "-G", "-H", "-P", "-S" shorthands
  const shortMatch = raw.match(/^(.+)-([AGHPS])$/i);
  if (shortMatch) {
    const [, base, letter] = shortMatch;
    const formMap: Record<string, string> = {
      a: 'Alola',
      g: 'Galar',
      h: 'Hisui',
      p: 'Paldea',
      s: 'Sevii',
    };
    const suffix = formMap[letter.toLowerCase()];
    if (suffix) {
      const found = data.species.find(
        (s) => normalizeText(s.key) === normalizeText(`${base}-${suffix}`),
      );
      if (found) return found;
    }
  }

  // Handle "Mega Charizard X" / "Alolan Raichu" / "Seviian Dodrio"
  const parts = raw.split(/\s+/);
  if (parts.length >= 2) {
    const first = parts[0].toLowerCase();
    if (first === 'mega') {
      const rest = parts.slice(1).join(' ');
      const candidate = data.species.find(
        (s) => normalizeText(s.key) === normalizeText(`${rest}-Mega`) || normalizeText(s.displayName) === normalizeText(`${rest} (Mega)`),
      );
      if (candidate) return candidate;
      const last = parts[parts.length - 1].toUpperCase();
      if (last === 'X' || last === 'Y') {
        const base = parts.slice(1, -1).join(' ');
        const megaXY = data.species.find(
          (s) => normalizeText(s.key) === normalizeText(`${base}-Mega-${last}`),
        );
        if (megaXY) return megaXY;
      }
    }
    if (REVERSE_FORM_ALIASES[first]) {
      const rest = parts.slice(1).join(' ');
      const form = REVERSE_FORM_ALIASES[first];
      const candidate = data.species.find(
        (s) => normalizeText(s.key) === normalizeText(`${rest}-${form}`),
      );
      if (candidate) return candidate;
    }
  }

  // Strip parentheticals or "-*" suffixes as last resort
  const baseName = raw.replace(/\s*\([^)]*\)\s*/g, '').split('-')[0].trim();
  const baseNorm = normalizeText(baseName);
  return data.species.find((s) => normalizeText(s.key) === baseNorm || normalizeText(s.name) === baseNorm);
}

export function resolveMoveByName(name: string, data: AtlasDataset) {
  const raw = name.trim();
  if (!raw) return undefined;
  const norm = normalizeText(raw);
  const aliased = MOVE_INPUT_ALIASES[norm];
  if (aliased) {
    const found = data.moves.find((m) => normalizeText(m.name) === normalizeText(aliased));
    if (found) return found;
  }
  const exact = data.moves.find((m) => normalizeText(m.name) === norm);
  if (exact) return exact;
  if (norm.startsWith('hidden power')) {
    return data.moves.find((m) => normalizeText(m.name) === 'hidden power');
  }
  return undefined;
}

function parseStatLine(line: string, base: CalcStats): CalcStats {
  const result: CalcStats = { ...base };
  const body = line.replace(/^(EVs|IVs):\s*/i, '');
  for (const part of body.split('/')) {
    const m = part.trim().match(/^(\d+)\s+([a-zA-Z.]+)$/);
    if (!m) continue;
    const val = Number(m[1]);
    const key = STAT_KEY_MAP[m[2].toLowerCase()];
    if (key && Number.isFinite(val)) {
      result[key] = Math.max(0, Math.min(line.toUpperCase().startsWith('IV') ? 31 : 252, val));
    }
  }
  return result;
}

export function parsePokepaste(text: string, data: AtlasDataset, defaultLevel = 50): CalcMonSet[] {
  const blocks = text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const out: CalcMonSet[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) continue;

    // Header: [Nickname (Species)] [(M)/(F)] [@ Item]
    let header = lines[0];
    let item = '';
    const atIdx = header.indexOf(' @ ');
    if (atIdx !== -1) {
      item = header.slice(atIdx + 3).trim();
      header = header.slice(0, atIdx).trim();
    }

    let gender: 'M' | 'F' | undefined;
    const genderMatch = header.match(/\s+\((M|F)\)$/i);
    if (genderMatch) {
      gender = genderMatch[1].toUpperCase() as 'M' | 'F';
      header = header.slice(0, -genderMatch[0].length).trim();
    }

    let nickname: string | undefined;
    let rawSpecies = header;
    const nickMatch = header.match(/^(.*?)\s*\(([^()]+)\)$/);
    if (nickMatch) {
      const candidateSpecies = resolveSpeciesByName(nickMatch[2].trim(), data);
      if (candidateSpecies) {
        nickname = nickMatch[1].trim() || undefined;
        rawSpecies = candidateSpecies.displayName;
      } else {
        nickname = nickMatch[1].trim() || undefined;
        rawSpecies = nickMatch[2].trim();
      }
    }

    const sp = resolveSpeciesByName(rawSpecies, data);
    const speciesName = sp ? sp.displayName : rawSpecies;
    const speciesId = sp?.id;

    let ability = '';
    if (sp && sp.abilities.length > 0) {
      ability = data.abilitiesById[sp.abilities[0].id]?.name || '';
    }
    let level = defaultLevel;
    let nature = 'Serious';
    let evs: CalcStats = { ...DEFAULT_EVS };
    let ivs: CalcStats = { ...DEFAULT_IVS };
    const moves: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^Ability:/i.test(line)) {
        ability = line.replace(/^Ability:\s*/i, '').trim();
      } else if (/^Level:/i.test(line)) {
        const parsed = parseInt(line.replace(/^Level:\s*/i, '').trim(), 10);
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) level = parsed;
      } else if (/^EVs:/i.test(line)) {
        evs = parseStatLine(line, DEFAULT_EVS);
      } else if (/^IVs:/i.test(line)) {
        ivs = parseStatLine(line, DEFAULT_IVS);
      } else if (/Nature$/i.test(line)) {
        const nat = line.replace(/\s*Nature$/i, '').trim();
        const foundNat = NATURES.find((n) => n.toLowerCase() === nat.toLowerCase());
        if (foundNat) nature = foundNat;
      } else if (/^[-•]\s*/.test(line)) {
        const mvRaw = line.replace(/^[-•]\s*/, '').replace(/\[([^\]]+)\]/g, ' $1').replace(/\s+/g, ' ').trim();
        if (mvRaw && moves.length < 4) {
          const mv = resolveMoveByName(mvRaw, data);
          // Preserve Hidden Power type if specified
          if (/^hidden power\s+\w+/i.test(mvRaw)) {
            moves.push(mvRaw);
          } else {
            moves.push(mv ? mv.name : mvRaw);
          }
        }
      }
    }

    // Ignore clearly non-pokemon blocks (no species matched and no moves/ability)
    if (!sp && moves.length === 0) continue;

    out.push({
      id: makeId(),
      nickname,
      speciesName,
      speciesId,
      level,
      nature,
      ability,
      item,
      gender,
      moves,
      ivs,
      evs,
      boosts: {},
      status: '',
      curHpPct: 100,
      source: 'paste',
    });
  }

  return out;
}

const SHOWDOWN_EXPORT_MOVE_MAP: Record<string, string> = {
  'Drain Kiss': 'Draining Kiss',
  'Disarm Cry': 'Disarming Voice',
  'Soupercell Slam': 'Supercell Slam',
};

export function serializePokepaste(team: CalcMonSet[], data?: AtlasDataset | null): string {
  return team
    .map((m) => {
      const sp = m.speciesId != null && data ? data.speciesById[m.speciesId] : undefined;
      const spName = sp?.key || m.speciesName;
      let head = m.nickname && m.nickname !== spName ? `${m.nickname} (${spName})` : spName;
      if (m.gender) head += ` (${m.gender})`;
      if (m.item) head += ` @ ${m.item}`;
      const lines = [head];
      if (m.ability) lines.push(`Ability: ${m.ability}`);
      lines.push(`Level: ${m.level}`);
      const evParts = (['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const)
        .filter((k) => m.evs[k] > 0)
        .map((k) => `${m.evs[k]} ${k === 'hp' ? 'HP' : k === 'atk' ? 'Atk' : k === 'def' ? 'Def' : k === 'spa' ? 'SpA' : k === 'spd' ? 'SpD' : 'Spe'}`);
      if (evParts.length) lines.push(`EVs: ${evParts.join(' / ')}`);
      const ivParts = (['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const)
        .filter((k) => m.ivs[k] !== 31)
        .map((k) => `${m.ivs[k]} ${k === 'hp' ? 'HP' : k === 'atk' ? 'Atk' : k === 'def' ? 'Def' : k === 'spa' ? 'SpA' : k === 'spd' ? 'SpD' : 'Spe'}`);
      if (ivParts.length) lines.push(`IVs: ${ivParts.join(' / ')}`);
      lines.push(`${m.nature} Nature`);
      for (const mv of m.moves) {
        if (!mv) continue;
        lines.push(`- ${SHOWDOWN_EXPORT_MOVE_MAP[mv] || mv}`);
      }
      return lines.join('\n');
    })
    .join('\n\n');
}

export function createCalcMonFromSpecies(
  speciesId: number | undefined,
  speciesName: string,
  level: number,
  data: AtlasDataset,
  opts?: { nickname?: string; source?: CalcMonSet['source'] },
): CalcMonSet {
  const sp = speciesId != null ? data.speciesById[speciesId] : resolveSpeciesByName(speciesName, data);
  const firstAb = sp?.abilities[0];
  const ability = firstAb ? firstAb.name || data.abilitiesById[firstAb.id]?.name || '' : '';

  // Pick up to 4 best damaging level-up moves <= level as smart starter defaults
  const defaultMoves: string[] = [];
  if (sp) {
    const learned = sp.levelupMoves
      .filter(([, lv]) => lv <= level)
      .map(([mid]) => data.movesById[mid])
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .sort((a, b) => (b.power > 1 ? b.power : 0) - (a.power > 1 ? a.power : 0));
    const seen = new Set<string>();
    for (const mv of learned) {
      if (defaultMoves.length >= 4) break;
      if (seen.has(mv.name)) continue;
      seen.add(mv.name);
      defaultMoves.push(mv.name);
    }
  }

  return {
    id: makeId(),
    nickname: opts?.nickname,
    speciesName: sp?.displayName || speciesName,
    speciesId: sp?.id,
    level,
    nature: 'Serious',
    ability,
    item: '',
    moves: defaultMoves,
    ivs: { ...DEFAULT_IVS },
    evs: { ...DEFAULT_EVS },
    boosts: {},
    status: '',
    curHpPct: 100,
    source: opts?.source || 'manual',
  };
}
