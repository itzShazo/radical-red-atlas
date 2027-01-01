#!/usr/bin/env python3
"""
Parses all exported Pokémon Radical Red v4.1 Google Drive docs/spreadsheets
and JwowSquared/Radical-Red-Pokedex v4.1 data.js into normalized JSON files
in public/data/ and PNG sprites in public/sprites/.
"""
from __future__ import annotations

import ast
import base64
import datetime
import json
import re
import unicodedata
from pathlib import Path
from typing import Any

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw_docs"
OUT_DATA = ROOT / "public" / "data"
OUT_SPRITES = ROOT / "public" / "sprites"

STAT_KEYS = {"HP": "hp", "ATK": "atk", "DEF": "def", "SPA": "spa", "SPD": "spd", "SPE": "spe"}

ITEM_ALIASES = {
    "well. mask": "Wellspring Mask",
    "hearth. mask": "Hearthflame Mask",
    "corner. mask": "Cornerstone Mask",
    "h. duty boots": "Heavy-Duty Boots",
    "heavyd. boots": "Heavy-Duty Boots",
    "heavy duty boots": "Heavy-Duty Boots",
    "booster e.": "Booster Energy",
    "l. orb": "Life Orb",
    "c. band": "Choice Band",
    "c. specs": "Choice Specs",
    "c. scarf": "Choice Scarf",
    "f. sash": "Focus Sash",
    "a. vest": "Assault Vest",
    "w. policy": "Weakness Policy",
    "weakness pol.": "Weakness Policy",
    "t. spray": "Throat Spray",
    "w. herb": "White Herb",
    "p. herb": "Power Herb",
    "m. herb": "Mental Herb",
    "e. belt": "Expert Belt",
    "l. clay": "Light Clay",
    "r. helmet": "Rocky Helmet",
    "b. sludge": "Black Sludge",
    "f. orb": "Flame Orb",
    "t. orb": "Toxic Orb",
    "c. berry": "Custap Berry",
    "s. berry": "Sitrus Berry",
    "y. berry": "Yache Berry",
    "b. juice": "Berry Juice",
    "e. button": "Eject Button",
    "e. pack": "Eject Pack",
    "terrain exten.": "Terrain Extender",
    "terrain extend.": "Terrain Extender",
}

MOVE_ALIASES = {
    "behembash": "behemothbash",
    "behemblade": "behemothblade",
    "behemobash": "behemothbash",
    "behemoblade": "behemothblade",
    "ceaseedge": "ceaselessedge",
    "clangscales": "clangingscales",
    "clangsoul": "clangoroussoul",
    "dazzgleam": "dazzlinggleam",
    "diamstorm": "diamondstorm",
    "disarmvoice": "disarmcry",
    "disarmingvoice": "disarmcry",
    "doubleibash": "doubleironbash",
    "dragonhamm": "dragonhammer",
    "drainingkiss": "drainkiss",
    "drainkiss": "drainkiss",
    "dynacannon": "dynamaxcannon",
    "dynamich": "dynamicpunch",
    "dynampunch": "dynamicpunch",
    "eathquake": "earthquake",
    "expandforce": "expandingforce",
    "firstimpress": "firstimpression",
    "gigahammer": "gigatonhammer",
    "headlonrush": "headlongrush",
    "highhorsep": "highhorsepower",
    "highjkick": "highjumpkick",
    "hyperspfury": "hyperspacefury",
    "matchagot": "matchagotcha",
    "mistyexplosi": "mistyexplosion",
    "parabcharge": "paraboliccharge",
    "populabomb": "populationbomb",
    "powuppunch": "poweruppunch",
    "precipblades": "precipiceblades",
    "scorchsands": "scorchingsands",
    "steamerupt": "steameruption",
    "stomtantrum": "stompingtantrum",
    "supercellslam": "soupercellslam",
    "surgstrikes": "surgingstrikes",
    "thousarrows": "thousandarrows",
    "thundkick": "thunderouskick",
    "watershurik": "watershuriken",
}

ABILITY_ALIASES = {
    "neutralizegas": "neutralizinggas",
    "neutralizinggas": "neutralizegas",
    "electromrphosis": "electromorphosis",
    "electromorphosis": "electromrphosis",
    "swordofruin": "swordsofruin",
    "swordsofruin": "swordofruin",
    "comotose": "comatose",
    "dauntlesssheild": "dauntlessshield",
}

ABILITY_DISPLAY_FIXES = {
    "OrichalcumPulse": "Orichalcum Pulse",
    "SupremeOverlord": "Supreme Overlord",
    "ThermalExchange": "Thermal Exchange",
    "WaterCompaction": "Water Compaction",
    "Electromrphosis": "Electromorphosis",
    "Neutralize Gas": "Neutralizing Gas",
    "Sword Of Ruin": "Swords of Ruin",
}

MOVE_DESC_FIXES = {
    824: "Raises allies' critical-hit ratio; grants a larger boost to Dragon-type allies.",
}

# Spoilers: late-game story + rematch + Johto + E4 + Postgame
SPOILER_CATEGORIES = {"Indigo League", "Postgame", "Johto Leaders", "Kanto Rematch"}
SPOILER_NAME_KEYWORDS = (
    "sabrina", "koga", "blaine", "clair", "cerulean cave", "victory road",
    "partner lance", "champion", "giovanni silph", "silph co", "ketchup",
    "route 22 #2", "route 23", "cinnabar", "fuchsia",
)


def clean_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, datetime.datetime):
        return f"{val.month}-{val.day}"
    if isinstance(val, float):
        if val.is_integer():
            return str(int(val))
        return f"{val:g}"
    s = str(val).replace("\xa0", " ")
    s = re.sub(r"_x[0-9a-fA-F]{4}_", "", s).strip()
    return re.sub(r"[ \t]+", " ", s)


def title_case(s: str) -> str:
    t = s.title()
    t = re.sub(r"'S\b", "'s", t)
    t = re.sub(r"'T\b", "'t", t)
    t = re.sub(r"\b(B?[1-9]F)\b", lambda m: m.group(1).upper(), t, flags=re.I)
    t = re.sub(r"\bS\.S\.\b", "S.S.", t, flags=re.I)
    t = re.sub(r"\bMt\.\b", "Mt.", t, flags=re.I)
    t = re.sub(r"\bEx\b", "EX", t)
    t = re.sub(r"\bVs\.?\b", "vs.", t, flags=re.I)
    t = re.sub(r"\bVermillion\b", "Vermilion", t, flags=re.I)
    return t


def fmt_rate(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, (int, float)):
        if 0 < val <= 1:
            return f"{val * 100:g}%"
        return f"{val:g}"
    s = clean_str(val)
    try:
        f = float(s)
        if 0 < f <= 1:
            return f"{f * 100:g}%"
        return f"{f:g}"
    except ValueError:
        return s


def norm_key(s: str) -> str:
    s = s.lower().strip()
    s = s.replace("’", "'").replace("é", "e").replace("♀", "-f").replace("♂", "-m")
    s = s.replace("tapu ", "tapu").replace("mr. ", "mr").replace("mr ", "mr")
    s = re.sub(r"[^a-z0-9]+", "", s)
    return s


def slugify(s: str) -> str:
    s = s.lower().strip().replace("’", "").replace("'", "").replace("é", "e")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def resolve_move_id(name: str, move_lookup: dict[str, int]) -> int | None:
    nk = norm_key(name)
    if nk in move_lookup:
        return move_lookup[nk]
    if nk.startswith("hp") and len(nk) > 2:
        return move_lookup.get("hiddenpower")
    mapped = MOVE_ALIASES.get(nk)
    if mapped and mapped in move_lookup:
        return move_lookup[mapped]
    return None


def resolve_ability_id(raw: str, ability_lookup: dict[str, int]) -> int | None:
    if not raw:
        return None
    primary = re.split(r"\s*/\s*|\s+or\s+", raw, flags=re.I)[0].strip()
    primary = re.sub(r"\s*\([^)]*\)\s*", " ", primary).strip()
    nk = norm_key(primary)
    if nk in ability_lookup:
        return ability_lookup[nk]
    mapped = ABILITY_ALIASES.get(nk)
    if mapped and mapped in ability_lookup:
        return ability_lookup[mapped]
    return None


def format_display_name(raw_key: str, base_name: str) -> tuple[str, str | None]:
    k = raw_key or base_name
    if k == base_name:
        return base_name, None
    if k.startswith(base_name + "-"):
        suffix = k[len(base_name) + 1:].replace("-", " ")
        return f"{base_name} ({suffix})", suffix
    return k.replace("-", " "), None


def decode_evo_method(evo: list[Any], types: dict, items: dict, moves: dict, species: dict) -> str:
    method_id = evo[0]
    param = evo[1]
    extra = evo[3] if len(evo) > 3 else 0
    if method_id == 1:
        return "Level up with high Friendship"
    if method_id == 2:
        return "Level up with Friendship (Day)"
    if method_id == 3:
        return "Level up with Friendship (Night)"
    if method_id in (4, 13):
        return f"Level {param}"
    if method_id == 7:
        item_name = items.get(param, {}).get("name", f"Item #{param}")
        if param == 101:
            return f"Use {item_name} ({'Female' if extra == 254 else 'Male'})"
        return f"Use {item_name}"
    if method_id == 8:
        return f"Level {param} (Atk > Def)"
    if method_id == 9:
        return f"Level {param} (Atk = Def)"
    if method_id == 10:
        return f"Level {param} (Atk < Def)"
    if method_id in (11, 12):
        return f"Level {param} (50% branch)"
    if method_id == 14:
        return "Evolve Ninjask w/ open party slot & Poké Ball"
    if method_id == 16:
        return f"Level {param} (Rain in overworld)"
    if method_id == 17:
        tname = types.get(param, {}).get("name", "?")
        return f"Friendship + {tname}-type move"
    if method_id == 18:
        tname = types.get(extra, {}).get("name", "?")
        return f"Level {param} w/ {tname}-type in party"
    if method_id == 20:
        return f"Level {param} (Male)"
    if method_id == 21:
        return f"Level {param} (Female)"
    if method_id == 22:
        return f"Level {param} (Night)"
    if method_id == 23:
        return f"Level {param} (Day)"
    if method_id == 26:
        mname = moves.get(param, {}).get("name", f"Move #{param}")
        return f"Level up knowing {mname}"
    if method_id == 27:
        sname = species.get(param, {}).get("key", species.get(param, {}).get("name", "?"))
        return f"Level up w/ {sname} in party"
    if method_id == 28:
        tod = "Day" if extra == 1041 else "Night" if extra == 5144 else "Dusk"
        return f"Level {param} ({tod})"
    if method_id == 30:
        return f"Level {param} (Amped Nature)"
    if method_id == 31:
        return f"Level {param} (Low Key Nature)"
    if method_id == 254:
        if extra == 2:
            mname = moves.get(param, {}).get("name", f"Move #{param}")
            return f"Level up knowing {mname}"
        item_name = items.get(param, {}).get("name", f"Item #{param}")
        return f"Use {item_name}"
    return "Special Evolution"


def load_pokedex_js() -> dict[str, Any]:
    path = RAW / "rr_pokedex" / "data.js"
    print(f"Loading {path} ...")
    text = path.read_text(encoding="utf-8").strip()
    if text.endswith(";"):
        text = text[:-1]
    return ast.literal_eval(text)


def extract_sprites(sprites_dict: dict[Any, str]) -> set[int]:
    OUT_SPRITES.mkdir(parents=True, exist_ok=True)
    saved: set[int] = set()
    for k, v in sprites_dict.items():
        if not isinstance(k, int) or not isinstance(v, str) or not v.startswith("data:image/png;base64,"):
            continue
        (OUT_SPRITES / f"{k}.png").write_bytes(base64.b64decode(v.split(",", 1)[1]))
        saved.add(k)
    print(f"Extracted {len(saved)} PNG sprites to {OUT_SPRITES}")
    return saved


def build_name_lookup(species_list: list[dict[str, Any]]) -> dict[str, int]:
    lookup: dict[str, int] = {}
    for s in species_list:
        for candidate in (s["key"], s["displayName"], s["name"]):
            nk = norm_key(candidate)
            if nk and nk not in lookup:
                lookup[nk] = s["id"]
        k = s["key"].lower()
        for suf, repl in [("-alola", "a"), ("-galar", "g"), ("-hisui", "h"), ("-paldea", "p"), ("-sevii", "s")]:
            if k.endswith(suf):
                base = k[: -len(suf)]
                lookup.setdefault(norm_key(f"{base}-{repl}"), s["id"])
                lookup.setdefault(norm_key(f"{repl}-{base}"), s["id"])
        if "-mega" in k:
            lookup.setdefault(norm_key(k.replace("-mega-x", "-megax").replace("-mega-y", "-megay")), s["id"])

    manual = {
        "nidoranm": "Nidoran-M",
        "nidoranf": "Nidoran-F",
        "farfetchdg": "Farfetchd-Galar",
        "farfetchdgalar": "Farfetchd-Galar",
        "mrmimeg": "Mr. Mime-Galar",
        "mrrime": "Mr. Rime",
        "sirfetchd": "Sirfetchd",
        "deoxysa": "Deoxys-Attack",
        "deoxysd": "Deoxys-Defense",
        "deoxyss": "Deoxys-Speed",
        "darmanitang": "Darmanitan-Galar",
        "darmanitanz": "Darmanitan-Zen",
        "darmanitangz": "Darmanitan-Galar-Zen",
        "hoopau": "Hoopa-Unbound",
        "kyogrep": "Kyogre-Primal",
        "groudonp": "Groudon-Primal",
        "zacianc": "Zacian-Crowned",
        "zamazentac": "Zamazenta-Crowned",
        "kyuremb": "Kyurem-Black",
        "kyuremw": "Kyurem-White",
        "eternatusmax": "Eternatus-Eternamax",
        "centiskorchmegas": "Centiskorch-Sevii-Mega",
        "wishiwashisch": "Wishiwashi-School",
        "wishiwashissch": "Wishiwashi-Sevii-School",
        "wormadamsa": "Wormadam-Sandy",
        "wormadamt": "Wormadam-Trash",
        "cramorantgorg": "Cramorant-Gorging",
        "cramorantgulp": "Cramorant-Gulping",
        "basculinblue": "Basculin-Blue-Striped",
        "ogerponw": "Ogerpon-Wellspring",
        "ogerponh": "Ogerpon-Hearthflame",
        "ogerponc": "Ogerpon-Cornerstone",
        "calyrexice": "Calyrex-Ice",
        "calyrexi": "Calyrex-Ice",
        "calyrexshadow": "Calyrex-Shadow",
        "calyrexs": "Calyrex-Shadow",
        "urshifurapid": "Urshifu-Rapid-Strike",
        "urshifur": "Urshifu-Rapid-Strike",
        "urshifurs": "Urshifu-Rapid-Strike",
        "urshifuss": "Urshifu",
        "rotomw": "Rotom-Wash",
        "rotomh": "Rotom-Heat",
        "rotomc": "Rotom-Mow",
        "rotomf": "Rotom-Frost",
        "rotoms": "Rotom-Fan",
        "lycanrocmid": "Lycanroc",
        "lycanrocmidnight": "Lycanroc-Midnight",
        "lycanrocdusk": "Lycanroc-Dusk",
        "lycanrocd": "Lycanroc-Dusk",
        "toxtricityamped": "Toxtricity",
        "toxtricitylowkey": "Toxtricity-Low-Key",
        "indeedeem": "Indeedee",
        "indeedeef": "Indeedee-F",
        "basculegionm": "Basculegion",
        "basculegionf": "Basculegion-F",
        "tauroscombat": "Tauros-Paldea-Combat",
        "taurosblaze": "Tauros-Paldea-Blaze",
        "taurosaqua": "Tauros-Paldea-Aqua",
        "taurospaldeafire": "Tauros-Paldea-Blaze",
        "taurospaldeawater": "Tauros-Paldea-Aqua",
        "taurospcombat": "Tauros-Paldea-Combat",
        "taurospblaze": "Tauros-Paldea-Blaze",
        "taurospaqua": "Tauros-Paldea-Aqua",
        "taurosc": "Tauros-Paldea-Combat",
        "taurosb": "Tauros-Paldea-Blaze",
        "taurosa": "Tauros-Paldea-Aqua",
        "zygarde50": "Zygarde",
        "zygarde10": "Zygarde-10%",
        "zygardecomplete": "Zygarde-Complete",
        "zygardec": "Zygarde-Complete",
        "miniorcore": "Minior",
        "flabebe": "Flabebe",
        "typenull": "Type: Null",
        "jangmoo": "Jangmo-o",
        "hakamoo": "Hakamo-o",
        "kommoo": "Kommo-o",
        "hooh": "Ho-Oh",
        "porygonz": "Porygon-Z",
        "porygon2": "Porygon2",
        "landorust": "Landorus-Therian",
        "thundurust": "Thundurus-Therian",
        "tornadust": "Tornadus-Therian",
        "enamorust": "Enamorus-Therian",
        "shaymins": "Shaymin-Sky",
        "shayminsky": "Shaymin-Sky",
        "giratinao": "Giratina-Origin",
        "dialgao": "Dialga-Origin",
        "palkiao": "Palkia-Origin",
        "ursalunabm": "Ursaluna-Bloodmoon",
        "ursalunabloodmoon": "Ursaluna-Bloodmoon",
        "palafinh": "Palafin-Hero",
        "charizardmegax": "Charizard-Mega-X",
        "charizardmegay": "Charizard-Mega-Y",
        "mewtwomegax": "Mewtwo-Mega-X",
        "mewtwomegay": "Mewtwo-Mega-Y",
        "necrozmadm": "Necrozma-Dusk-Mane",
        "necrozmadw": "Necrozma-Dawn-Wings",
        "necrozmaultra": "Necrozma-Ultra",
        "doduos": "Doduo-Sevii",
        "dodrios": "Dodrio-Sevii",
        "milotics": "Milotic-Sevii",
        "noiverns": "Noivern-Sevii",
        "ursarings": "Ursaring-Sevii",
        "dhelmises": "Dhelmise-Sevii",
        "clawitzers": "Clawitzer-Sevii",
        "centiskorchs": "Centiskorch-Sevii",
        "zebstrikas": "Zebstrika-Sevii",
        "carnivines": "Carnivine-Sevii",
        "wishiwashis": "Wishiwashi-Sevii",
        "lokixs": "Lokix-Sevii",
        "feebass": "Feebas-Sevii",
        "mantykes": "Mantyke-Sevii",
        "mantines": "Mantine-Sevii",
        "teddiursas": "Teddiursa-Sevii",
        "blitzles": "Blitzle-Sevii",
        "claunchers": "Clauncher-Sevii",
        "noibats": "Noibat-Sevii",
        "sizzlipedes": "Sizzlipede-Sevii",
        "nymbles": "Nymble-Sevii",
    }
    by_exact_key = {norm_key(s["key"]): s["id"] for s in species_list}
    for alias, target in manual.items():
        tid = by_exact_key.get(norm_key(target))
        if tid is not None:
            lookup[norm_key(alias)] = tid
    return lookup


def resolve_species_id(raw: str, lookup: dict[str, int]) -> int | None:
    if not raw:
        return None
    s = re.sub(r"\s*\([^)]*\)\s*", " ", raw.strip()).strip()
    nk = norm_key(s)
    if nk in lookup:
        return lookup[nk]
    s2 = re.sub(r"[*†‡]+$", "", s).strip()
    nk2 = norm_key(s2)
    if nk2 in lookup:
        return lookup[nk2]
    m = re.match(r"^(Alolan?|Galarian?|Hisuian?|Paldean?|Seviian?|Mega)\s+(.+)$", s2, re.I)
    if m:
        form = m.group(1).lower().rstrip("n")
        if form == "sevii":
            form = "sevii"
        nk3 = norm_key(f"{m.group(2)}-{form}")
        if nk3 in lookup:
            return lookup[nk3]
    base = s2.split("-")[0].strip()
    return lookup.get(norm_key(base))


def parse_followers_md() -> tuple[str, list[str], list[dict], list[dict]]:
    text = (RAW / "followers_4_1.md").read_text(encoding="utf-8")
    followers: list[str] = []
    in_list = False
    for line in text.splitlines():
        if "## **List of Follower" in line:
            in_list = True
            continue
        if in_list and line.strip().startswith("* "):
            for it in line.strip()[2:].split(","):
                it_clean = re.sub(r"\\(.)", r"\1", it).strip()
                it_clean = re.sub(r"\s*\([^)]*\)\s*", "", it_clean).strip()
                if it_clean:
                    followers.append(it_clean)
    follower_items = [
        {"requirement": "Rock / Ground / Steel Pokémon", "location": "Rock Tunnel", "reward": "Safety Goggles"},
        {"requirement": "Fire / Flying Pokémon", "location": "Celadon City Gym", "reward": "Red Card"},
        {"requirement": "Fighting Pokémon", "location": "Saffron City Fighting Dojo", "reward": "Protective Pads"},
        {"requirement": "Electric Pokémon", "location": "Power Plant", "reward": "Eject Button", "note": "Unobtainable in Hardcore Mode"},
    ]
    follower_npcs = [
        {"pokemon": "Yamper", "location": "Vermilion City Fan Club"},
        {"pokemon": "Sharpedo", "location": "Route 12"},
        {"pokemon": "Swampert", "location": "Saffron City"},
        {"pokemon": "Lucario", "location": "Celadon City"},
    ]
    return text, followers, follower_items, follower_npcs


def parse_useful_links_md() -> tuple[list[dict], list[dict], list[dict], list[dict]]:
    level_caps = [
        {"id": "brock", "milestone": "Start / Pre-Brock (1st Badge)", "defaultCap": 15, "hardcoreCap": 16, "easyCap": 18, "bossRef": "Brock"},
        {"id": "archer1", "milestone": "After 1st Badge / Pre-Mt. Moon Archer", "defaultCap": 22, "hardcoreCap": 23, "easyCap": 25, "bossRef": "Archer"},
        {"id": "misty", "milestone": "After Mt. Moon Archer / Pre-Misty", "defaultCap": 27, "hardcoreCap": 28, "easyCap": 30, "bossRef": "Misty"},
        {"id": "surge", "milestone": "After 2nd Badge / Pre-Lt. Surge", "defaultCap": 34, "hardcoreCap": 36, "easyCap": 37, "bossRef": "Lt. Surge"},
        {"id": "erika", "milestone": "After 3rd Badge / Pre-Erika", "defaultCap": 44, "hardcoreCap": 44, "easyCap": 47, "bossRef": "Erika"},
        {"id": "giovanni1", "milestone": "After 4th Badge / Pre-Game Corner Giovanni", "defaultCap": 47, "hardcoreCap": 47, "easyCap": 50, "bossRef": "Giovanni"},
        {"id": "silphduo", "milestone": "After Game Corner Giovanni / Pre-Silph Duo", "defaultCap": 56, "hardcoreCap": 56, "easyCap": 59, "bossRef": "Archer & Ariana"},
        {"id": "giovanni2", "milestone": "After Silph Duo / Pre-Silph Giovanni", "defaultCap": 57, "hardcoreCap": 57, "easyCap": 60, "bossRef": "Giovanni"},
        {"id": "sabrina", "milestone": "After Silph Giovanni / Pre-Sabrina", "defaultCap": 59, "hardcoreCap": 59, "easyCap": 62, "bossRef": "Sabrina"},
        {"id": "koga", "milestone": "After 5th Badge / Pre-Koga", "defaultCap": 68, "hardcoreCap": 68, "easyCap": 71, "bossRef": "Koga"},
        {"id": "may", "milestone": "After 6th Badge / Pre-Cinnabar May", "defaultCap": 73, "hardcoreCap": 73, "easyCap": 76, "bossRef": "May"},
        {"id": "blaine", "milestone": "After Cinnabar May / Pre-Blaine", "defaultCap": 76, "hardcoreCap": 76, "easyCap": 79, "bossRef": "Blaine"},
        {"id": "ccduo", "milestone": "After 7th Badge / Pre-Cerulean Cave Duo", "defaultCap": 79, "hardcoreCap": 79, "easyCap": 82, "bossRef": "Archer & Ariana"},
        {"id": "giovanni3", "milestone": "After Cerulean Cave Duo / Pre-Giovanni 3", "defaultCap": 80, "hardcoreCap": 80, "easyCap": 83, "bossRef": "Giovanni"},
        {"id": "clair", "milestone": "After Giovanni 3 / Pre-Clair", "defaultCap": 81, "hardcoreCap": 81, "easyCap": 84, "bossRef": "Clair"},
        {"id": "brendan", "milestone": "After 8th Badge / Pre-Route 22 Rival", "defaultCap": 82, "hardcoreCap": 82, "easyCap": 85, "bossRef": "Brendan"},
        {"id": "e4", "milestone": "Pre-Indigo League / Champion", "defaultCap": 85, "hardcoreCap": 85, "easyCap": 88, "bossRef": "Champion"},
        {"id": "postgame", "milestone": "Postgame (After Hall of Fame)", "defaultCap": 100, "hardcoreCap": 100, "easyCap": 100},
    ]
    secret_codes = [
        {"code": "Woyaopp", "place": "NES Console (Pallet Town)", "category": "QoL", "description": "Infinite Rare Candies + Pomeg Berries from the Youngster in Viridian City grass near the Pokémon Center."},
        {"code": "SO2Toxic", "place": "NES Console (Pallet Town)", "category": "QoL", "description": "Enables Care Packages giving items you could farm/thief/raid up to each milestone automatically on certain tiles."},
        {"code": "DexAll", "place": "NES Console (Pallet Town)", "category": "QoL", "description": "DexNav shows all possible wild Pokémon on a route even before seeing/registering them."},
        {"code": "TeamPreview", "place": "NES Console (Pallet Town)", "category": "Battle", "description": "Shows the opponent's entire team at all times during battle."},
        {"code": "EZCatch", "place": "NES Console (Pallet Town)", "category": "QoL", "description": "100% catch rate for every Poké Ball thrown."},
        {"code": "Seviian", "place": "Mystery Gift (Pokémon Center)", "category": "New Game+", "description": "Gives one Lv. 5 copy of each Seviian form (Doduo, Mantyke, Teddiursa, Feebas, Carnivine, Blitzle, Clauncher, Noibat, Dhelmise, Wishiwashi, Sizzlipede, Nymble)."},
        {"code": "Random6", "place": "Mystery Gift (Pokémon Center)", "category": "New Game+", "description": "Gives 6 random unevolved Pokémon (no duplicate lines, except regional forms)."},
        {"code": "Puzzle", "place": "Mystery Gift (Pokémon Center)", "category": "New Game+", "description": "Auto-completes the Puzzle Battles in Viridian School (Pokévial), Cerulean City (Move Relearner), and Fuchsia City (Egg Move Tutor)."},
        {"code": "Mega", "place": "Mystery Gift (Pokémon Center)", "category": "New Game+", "description": "After 3 badges, gives one of each Mega Stone and unlocks Mega Evolution early."},
    ]
    for t in ["Normal", "Fire", "Water", "Grass", "Electric", "Flying", "Fighting", "Bug", "Poison", "Rock", "Ground", "Psychic", "Ghost", "Ice", "Dragon", "Dark", "Steel", "Fairy"]:
        secret_codes.append({
            "code": t,
            "place": "Mystery Gift (Pokémon Center)",
            "category": "NG+ Monotype Random6",
            "description": f"Redeemable once per save: gives 6 random unevolved/single-stage {t}-type Pokémon.",
        })
    emulators = [
        {"platform": "PC", "recommended": ["mGBA (v0.10.1+)", "VBA-RR (v23.6 / v24)", "BizHawk (2.9.1)"]},
        {"platform": "Android", "recommended": ["MyBoy! (Free / Pro)", "Pizza Boy (Basic / Pro)"]},
        {"platform": "iOS", "recommended": ["Delta", "GBA4iOS"], "note": "DO NOT use Eclipse — it breaks mandatory battles and makes the game unbeatable."},
    ]
    external_links = [
        {"title": "Online Patcher", "url": "https://patch.radicalred.net/", "description": "Patch a clean 1636 - Pokemon Fire Red (U)(Squirrels).gba ROM to v4.1."},
        {"title": "Radical Red Online Pokédex", "url": "https://dex.radicalred.net", "description": "Official online dex tool for stats, abilities, and learnsets."},
        {"title": "Radical Red Damage Calculator", "url": "https://calc.radicalred.net/", "description": "Showdown-based calculator pre-loaded with RR stats & Hardcore bosses."},
        {"title": "Radical Red Showdown Server", "url": "https://play.radicalred.net/", "description": "Play PVP with Radical Red mechanics, moves, items, and abilities."},
        {"title": "Moveset Database", "url": "https://movesets.radicalred.net/", "description": "Competitive moveset ideas for Radical Red Pokémon."},
        {"title": "Puzzles Solution Video", "url": "https://youtu.be/g67TfJy8M1E", "description": "Video walkthrough for puzzle battles."},
        {"title": "Silph Co. & Mansion Puzzles (v4.1)", "url": "https://www.youtube.com/watch?v=1jDnYXQEqU8", "description": "Updated v4.1 upgraded Silph Scope puzzle solutions."},
        {"title": "Unlocking Postgame Video Guide", "url": "https://www.youtube.com/watch?v=sGDOgoiQBQI", "description": "How to start the postgame after the Hall of Fame (Route 16 house)."},
        {"title": "Official Discord Server", "url": "http://discord.gg/radicalred", "description": "Community, #rr-faq, patching help, and documentation reports."},
    ]
    return level_caps, secret_codes, emulators, external_links


def parse_trainer_order(ws) -> list[dict[str, Any]]:
    order: list[dict[str, Any]] = []
    rows = list(ws.iter_rows(max_col=12, values_only=True))
    i = 0
    while i < len(rows):
        row = rows[i]
        c3 = clean_str(row[2] if len(row) > 2 else "")
        c4 = clean_str(row[3] if len(row) > 3 else "")
        c6 = clean_str(row[5] if len(row) > 5 else "")
        optional = False
        if c3.upper() == "(OPTIONAL)":
            optional = True
            i += 1
            if i < len(rows):
                row = rows[i]
                c4 = clean_str(row[3] if len(row) > 3 else "")
                c6 = clean_str(row[5] if len(row) > 5 else "")
        if c4 and c4.upper() not in ("", "LEVEL CAPS") and not c4.startswith("(!)"):
            cap = None
            if c6:
                try:
                    cap = int(float(c6))
                except ValueError:
                    pass
            loc = ""
            if i + 1 < len(rows):
                loc = clean_str(rows[i + 1][3] if len(rows[i + 1]) > 3 else "")
            order.append({
                "name": title_case(c4) if c4.isupper() else c4,
                "location": title_case(loc) if loc.isupper() else loc,
                "levelCap": cap,
                "optional": optional,
            })
            i += 2
            continue
        i += 1
    return order


def parse_boss_sheet(
    ws,
    category: str,
    mode: str,
    species_lookup: dict[str, int],
    move_lookup: dict[str, int],
    ability_lookup: dict[str, int],
) -> list[dict[str, Any]]:
    grid = list(ws.iter_rows(values_only=True))
    nrows = len(grid)
    bosses: list[dict[str, Any]] = []

    def cell(r: int, c: int) -> str:
        if r < 0 or r >= nrows or c < 0 or c >= len(grid[r]):
            return ""
        return clean_str(grid[r][c])

    base_rows = [
        r for r in range(nrows)
        if any(cell(r, c).upper() == "BASE STATS" for c in (4, 9, 14, 19, 24, 29))
    ]

    seen_subtitles: dict[int, str] = {}
    seen_effects: dict[int, str] = {}
    last_sub = ""
    last_eff = ""
    base_idx = 0
    for r in range(nrows):
        txt_row = " ".join(cell(r, c) for c in range(min(32, len(grid[r]) if r < nrows else 0))).strip()
        if txt_row.startswith("(!)") and "CLICK" not in txt_row.upper() and "ZOOM" not in txt_row.upper():
            last_sub = re.sub(r"^\(!\)\s*", "", txt_row).strip()
        elif "BATTLE EFFECT:" in txt_row.upper():
            last_eff = re.sub(r".*BATTLE EFFECT:\s*", "", txt_row, flags=re.I).strip()
        if base_idx < len(base_rows) and r == base_rows[base_idx]:
            seen_subtitles[r] = last_sub
            seen_effects[r] = last_eff
            last_sub = ""
            last_eff = ""
            base_idx += 1

    for idx, br in enumerate(base_rows):
        trainer_label = ""
        species_row = -1
        for dr in range(8, 16):
            cand = br - dr
            if cand < 0:
                break
            c2 = cell(cand, 2)
            has_mon = bool(cell(cand, 4))
            if c2 and not c2.upper().startswith("(!)") and "BATTLE EFFECT" not in c2.upper() and "SPEED STAT" not in c2.upper() and "BASE STATS" not in c2.upper():
                if not trainer_label:
                    trainer_label = c2
                if has_mon and species_row == -1:
                    species_row = cand
            elif has_mon and species_row == -1 and dr >= 10:
                lv_cand = cell(cand + 1, 4)
                if lv_cand and (re.match(r"^\d+(\.\d+)?$", lv_cand) or "highest" in lv_cand.lower() or "lv" in lv_cand.lower()):
                    species_row = cand

        if species_row == -1:
            species_row = br - 12
        if not trainer_label:
            for cand in range(max(0, species_row - 2), min(nrows, br)):
                c2 = cell(cand, 2)
                if c2 and "BASE STATS" not in c2.upper() and "SPEED" not in c2.upper():
                    trainer_label = c2
                    break

        lines = [ln.strip() for ln in trainer_label.replace("\r", "").split("\n") if ln.strip()]
        display_name = title_case(" ".join(lines)) if lines else f"{category} #{idx + 1}"
        name_short = title_case(lines[-1]) if lines else display_name

        team: list[dict[str, Any]] = []
        slot_cols = [c for c in range(len(grid[br])) if cell(br, c).upper() == "BASE STATS"]
        for c in slot_cols:
            sp_name = cell(species_row, c)
            if not sp_name or sp_name.upper() in ("BASE STATS", "SPEED STAT:"):
                continue
            level = cell(species_row + 1, c)
            mid_vals = [(mr, cell(mr, c)) for mr in range(species_row + 2, br) if cell(mr, c)]
            nature = ""
            ability = ""
            item = ""
            moves: list[str] = []
            if len(mid_vals) >= 3:
                nature = mid_vals[0][1]
                ability = mid_vals[1][1].replace("\n", " / ")
                item_raw = mid_vals[2][1]
                item = "" if item_raw.lower() in ("no item", "none", "-") else ITEM_ALIASES.get(item_raw.lower(), item_raw)
                moves = [m[1] for m in mid_vals[3:7] if m[1] and m[1].lower() not in ("none", "-")]
            elif len(mid_vals) == 2:
                nature, ability = mid_vals[0][1], mid_vals[1][1]

            base_stats: dict[str, int] = {}
            evs: dict[str, int] = {}
            for sr in range(br + 1, min(nrows, br + 8)):
                st_label = cell(sr, c).upper()
                if st_label in STAT_KEYS:
                    key = STAT_KEYS[st_label]
                    bs_val = cell(sr, c + 1)
                    ev_val = cell(sr, c + 3)
                    if bs_val:
                        try:
                            base_stats[key] = int(float(bs_val))
                        except ValueError:
                            pass
                    if ev_val:
                        try:
                            evs[key] = int(float(ev_val))
                        except ValueError:
                            pass

            speed_stat = ""
            extra_speed = ""
            for sr in range(br + 7, min(nrows, br + 10)):
                lbl = cell(sr, c)
                val = cell(sr, c + 3)
                if "SPEED STAT" in lbl.upper() and val:
                    speed_stat = val
                elif lbl and "SPEED" not in lbl.upper() and val and re.match(r"^\d", val):
                    extra_speed = f"{lbl.rstrip(':')}: {val}"
                elif lbl and lbl.endswith(":") and val and "BASE" not in lbl.upper():
                    extra_speed = f"{lbl.rstrip(':')}: {val}"

            sp_id = resolve_species_id(sp_name, species_lookup)
            ab_id = resolve_ability_id(ability, ability_lookup)
            move_ids = [resolve_move_id(m, move_lookup) for m in moves]

            team.append({
                "speciesName": sp_name,
                "speciesId": sp_id,
                "level": level,
                "nature": nature,
                "ability": ability,
                "abilityId": ab_id,
                "item": item,
                "moves": moves,
                "moveIds": move_ids,
                "baseStats": base_stats,
                "evs": evs,
                "speedStat": speed_stat or None,
                "extraSpeed": extra_speed or None,
            })

        if not team:
            continue
        sub = seen_subtitles.get(br, "")
        eff = seen_effects.get(br, "")
        uid_base = f"{mode}-{slugify(category)}-{slugify(display_name)}"
        if sub:
            uid_base += f"-{slugify(sub)[:24]}"
        uid = f"{uid_base}-{idx}"
        dn_low = display_name.lower()
        is_spoiler = (
            category in SPOILER_CATEGORIES
            or any(kw in dn_low for kw in SPOILER_NAME_KEYWORDS)
        )
        bosses.append({
            "id": uid,
            "mode": mode,
            "category": category,
            "name": name_short,
            "displayName": display_name,
            "subtitle": sub or None,
            "battleEffect": eff or None,
            "spoiler": is_spoiler,
            "team": team,
        })
    return bosses


def parse_locations(species_lookup: dict[str, int]) -> tuple[list[dict[str, Any]], list[str]]:
    wb = openpyxl.load_workbook(RAW / "locations_4_1.xlsx", read_only=True, data_only=True)
    encounters: list[dict[str, Any]] = []

    # 1. Grass & Caves (Day R3-16, Night R18-31)
    ws = wb["Grass & Caves"]
    grid = list(ws.iter_rows(values_only=True))

    def gcell(r: int, c: int) -> Any:
        return grid[r][c] if 0 <= r < len(grid) and 0 <= c < len(grid[r]) else None

    for block_header_row, time_label, end_row in [(2, "Day", 16), (17, "Night", 31)]:
        if block_header_row >= len(grid):
            continue
        for c, val in enumerate(grid[block_header_row]):
            loc_name = clean_str(val)
            if not loc_name or loc_name.lower() in ("pokémon", "pokemon", "rarity", "level"):
                continue
            rarity_c = c - 1 if clean_str(gcell(block_header_row + 1, c - 1)).lower() == "rarity" else None
            if rarity_c is None:
                continue
            for rr in range(block_header_row + 2, end_row + 1):
                rate = gcell(rr, rarity_c)
                mon = clean_str(gcell(rr, rarity_c + 2)) or clean_str(gcell(rr, rarity_c + 1))
                lvl = clean_str(gcell(rr, rarity_c + 3))
                if mon and rate is not None:
                    encounters.append({
                        "location": title_case(loc_name) if loc_name.isupper() else loc_name,
                        "method": "Grass / Cave",
                        "time": time_label,
                        "pokemon": mon,
                        "speciesId": resolve_species_id(mon, species_lookup),
                        "rarity": fmt_rate(rate),
                        "level": lvl,
                    })

    # 2. Fishing & Surfing
    ws = wb["Fishing & Surfing"]
    fgrid = list(ws.iter_rows(values_only=True))

    def fcell(r: int, c: int) -> Any:
        return fgrid[r][c] if 0 <= r < len(fgrid) and 0 <= c < len(fgrid[r]) else None

    for r in range(len(fgrid)):
        rarity_cols = [c for c in range(len(fgrid[r])) if clean_str(fcell(r, c)).lower() == "rarity"]
        if not rarity_cols:
            continue
        method_label = ""
        for dr in (0, 1):
            for cc in range(0, 6):
                t = clean_str(fcell(r - dr, cc)).upper()
                if any(k in t for k in ("OLD ROD", "GOOD ROD", "SUPER ROD", "SURFING")):
                    method_label = title_case(t)
                    break
        if not method_label:
            method_label = "Fishing / Surfing"
        for rc in rarity_cols:
            loc_name = clean_str(fcell(r - 1, rc + 1)) or clean_str(fcell(r - 1, rc))
            if not loc_name:
                continue
            for rr in range(r + 1, min(len(fgrid), r + 8)):
                if clean_str(fcell(rr, rc)).lower() == "rarity":
                    break
                rate = fcell(rr, rc)
                mon = clean_str(fcell(rr, rc + 2)) or clean_str(fcell(rr, rc + 1))
                lvl = clean_str(fcell(rr, rc + 3))
                if not mon or any(k in mon.upper() for k in ("OLD ROD", "GOOD ROD", "SUPER ROD", "SURFING")):
                    break
                if rate is not None and not clean_str(rate).startswith("-"):
                    encounters.append({
                        "location": title_case(loc_name) if loc_name.isupper() else loc_name,
                        "method": method_label,
                        "time": "All",
                        "pokemon": mon,
                        "speciesId": resolve_species_id(mon, species_lookup),
                        "rarity": fmt_rate(rate),
                        "level": lvl,
                    })

    # 3. Safari Zone (correctly distinguish DAY TIME / NIGHT TIME / OLD ROD / GOOD ROD / SUPER ROD / SURFING)
    ws = wb["Safari Zone"]
    sgrid = list(ws.iter_rows(values_only=True))
    zone_name = "Safari Zone"
    for r in range(len(sgrid)):
        row = sgrid[r]
        first_vals = [clean_str(x) for x in row if clean_str(x)]
        if len(first_vals) == 1 and "ZONE" in first_vals[0].upper():
            zone_name = f"Safari Zone — {title_case(first_vals[0])}"
            continue
        rarity_cols = [c for c, v in enumerate(row) if clean_str(v).lower() == "rarity"]
        if not rarity_cols:
            continue
        for rc in rarity_cols:
            hdr = clean_str(sgrid[r - 1][rc + 1] if r > 0 and rc + 1 < len(sgrid[r - 1]) else "").upper()
            if "OLD ROD" in hdr:
                method, tod = "Old Rod", "All"
            elif "GOOD ROD" in hdr:
                method, tod = "Good Rod", "All"
            elif "SUPER ROD" in hdr:
                method, tod = "Super Rod", "All"
            elif "SURF" in hdr:
                method, tod = "Surfing", "All"
            elif "NIGHT" in hdr:
                method, tod = "Safari Zone", "Night"
            else:
                method, tod = "Safari Zone", "Day"
            for rr in range(r + 1, min(len(sgrid), r + 16)):
                rrow = sgrid[rr]
                if rc >= len(rrow):
                    break
                rate = rrow[rc]
                mon = clean_str(rrow[rc + 2] if rc + 2 < len(rrow) else None)
                lvl = clean_str(rrow[rc + 3] if rc + 3 < len(rrow) else None)
                if not mon:
                    break
                if rate is not None:
                    encounters.append({
                        "location": zone_name,
                        "method": method,
                        "time": tod,
                        "pokemon": mon,
                        "speciesId": resolve_species_id(mon, species_lookup),
                        "rarity": fmt_rate(rate),
                        "level": lvl,
                    })

    # 4. Raid Dens (no truncation on drops)
    ws = wb["Raid Dens"]
    rgrid = list(ws.iter_rows(values_only=True))
    for r in range(len(rgrid)):
        row = rgrid[r]
        c2 = clean_str(row[2] if len(row) > 2 else None)
        if c2.startswith("--") or (" -- " in c2):
            m = re.match(r"^[-\s]*(.+?)[-\s]*(★+)?$", c2)
            cur_loc = title_case(m.group(1).strip() if m else c2)
            cur_stars = m.group(2) if m and m.group(2) else ""
            if r + 1 < len(rgrid):
                mon_row = rgrid[r + 1]
                for c, val in enumerate(mon_row):
                    mon = clean_str(val)
                    if not mon or mon.lower() in ("drops:", "%", "rarity", "pp up", "reward", "???") or re.match(r"^\d+(\.\d+)?%?$", mon):
                        continue
                    drops: list[dict[str, str]] = []
                    for dr in range(r + 3, min(len(rgrid), r + 24)):
                        drow = rgrid[dr]
                        dc2 = clean_str(drow[2] if len(drow) > 2 else None)
                        if dc2.startswith("--") or " -- " in dc2:
                            break
                        item_name = clean_str(drow[c + 1] if c + 1 < len(drow) else None)
                        rate_val = drow[c + 3] if c + 3 < len(drow) else None
                        if item_name and not item_name.startswith("--"):
                            drops.append({"item": item_name, "rate": fmt_rate(rate_val)})
                    encounters.append({
                        "location": cur_loc,
                        "method": "Raid Den",
                        "time": "All",
                        "pokemon": mon,
                        "speciesId": resolve_species_id(mon, species_lookup),
                        "stars": cur_stars or None,
                        "drops": drops,
                    })

    # 5. Fossils (including Mt. Moon & Pewter Museum!)
    ws = wb["Fossils"]
    fgrid = list(ws.iter_rows(values_only=True))
    for r in range(len(fgrid)):
        row = fgrid[r]
        cols = [
            (c, clean_str(v))
            for c, v in enumerate(row)
            if any(k in clean_str(v).upper() for k in ("SHARD", "MT. MOON", "PEWTER MUSEUM")) and len(clean_str(v)) < 25
        ]
        if cols and r > 8:
            for c, hdr in cols:
                hu = hdr.upper()
                if "MT. MOON" in hu:
                    loc_lbl, note_lbl = "Mt. Moon", "Pick up fossil in Mt. Moon"
                elif "PEWTER" in hu:
                    loc_lbl, note_lbl = "Pewter Museum", "Old Amber in Pewter Museum"
                else:
                    loc_lbl, note_lbl = "Vermilion City (Fan Club)", f"Trade 1 {title_case(hdr)}"
                for rr in range(r + 1, len(fgrid)):
                    mon = clean_str(fgrid[rr][c + 1] if c + 1 < len(fgrid[rr]) else None) or clean_str(fgrid[rr][c] if c < len(fgrid[rr]) else None)
                    if mon and not re.match(r"^[-\s]*$", mon):
                        encounters.append({
                            "location": loc_lbl,
                            "method": "Fossil",
                            "time": "All",
                            "pokemon": mon,
                            "speciesId": resolve_species_id(mon, species_lookup),
                            "notes": note_lbl,
                        })

    # 6. Statics & Special Pokemon (clean canonical location; skip redundant pure-raid duplicates)
    def _norm_loc_key(s: str) -> str:
        s_ascii = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
        return re.sub(r"\s+", " ", s_ascii.lower()).strip()

    raid_locs_by_mon: dict[str, set[str]] = {}
    for enc in encounters:
        if enc.get("method") == "Raid Den":
            mk = str(enc.get("pokemon") or "").lower().strip()
            lk = _norm_loc_key(str(enc.get("location") or ""))
            if mk and lk:
                raid_locs_by_mon.setdefault(mk, set()).add(lk)

    ws = wb["Statics & Special Pokemon"]
    for row in ws.iter_rows(min_row=5, values_only=True):
        mon = clean_str(row[3] if len(row) > 3 else None) or clean_str(row[2] if len(row) > 2 else None)
        raw_loc = clean_str(row[5] if len(row) > 5 else None) or clean_str(row[4] if len(row) > 4 else None)
        if not mon or not raw_loc or mon.upper() in ("POKEMON", "POKÉMON"):
            continue
        is_form_change = any(k in raw_loc.lower() for k in ("evolve ", "give ", "interact with", "form change", "holding ", "use "))
        loc_part = raw_loc
        if " - " in raw_loc:
            loc_part = raw_loc.split(" - ", 1)[1]
        loc_clean = re.split(r"(?<!Mt)(?<!Co)(?<!St)(?<!Mr)[.,;(]", loc_part)[0].strip().rstrip(".")
        if is_form_change and not any(k in loc_clean.lower() for k in ("route", "city", "town", "cave", "island", "forest", "tower", "lab", "mansion", "dojo", "safari", "mt.")):
            loc_clean = "Evolution / Form Change"

        raw_low = raw_loc.lower()
        if "raid" in raw_low and " or " not in raw_low:
            mon_raids = raid_locs_by_mon.get(mon.lower().strip(), set())
            loc_key = _norm_loc_key(loc_clean)
            if any(loc_key == rl or loc_key.startswith(rl + " ") for rl in mon_raids):
                continue

        encounters.append({
            "location": loc_clean[:60] if loc_clean else "Special Encounter",
            "method": "Static / Special",
            "time": "All",
            "pokemon": mon,
            "speciesId": resolve_species_id(mon, species_lookup),
            "notes": raw_loc,
        })

    # 7. Egg Vendor & Game Corner
    ws = wb["Egg Vendor & Game Corner"]
    egrid = list(ws.iter_rows(values_only=True))
    mode_eg = "Egg Vendor"
    shard_headers: dict[int, str] = {}
    for r in range(len(egrid)):
        row = egrid[r]
        joined = " ".join(clean_str(x) for x in row if x).upper()
        if "GAME CORNER" in joined:
            mode_eg = "Game Corner"
            shard_headers = {}
            continue
        found_shards = [(c, clean_str(v)) for c, v in enumerate(row) if "SHARD" in clean_str(v).upper() and len(clean_str(v)) < 20]
        if found_shards:
            shard_headers = {c: title_case(s) for c, s in found_shards}
            continue
        if shard_headers:
            for c, sh in shard_headers.items():
                mon = clean_str(row[c] if c < len(row) else None)
                if mon and not mon.startswith("-"):
                    encounters.append({
                        "location": "Celadon City Mansion",
                        "method": "Egg Vendor",
                        "time": "All",
                        "pokemon": mon,
                        "speciesId": resolve_species_id(mon, species_lookup),
                        "notes": f"Trade 1 {sh}",
                    })
        elif mode_eg == "Game Corner":
            for v in row:
                txt = clean_str(v)
                if txt and len(txt) < 28 and resolve_species_id(txt, species_lookup):
                    encounters.append({
                        "location": "Celadon Game Corner",
                        "method": "Game Corner",
                        "time": "All",
                        "pokemon": txt,
                        "speciesId": resolve_species_id(txt, species_lookup),
                    })

    # 8. Trades (stop cleanly before next header row so no bogus 'Reward' entries)
    ws = wb["Trades"]
    tgrid = list(ws.iter_rows(values_only=True))
    for r in range(len(tgrid)):
        row = tgrid[r]
        hdrs = [(c, clean_str(v)) for c, v in enumerate(row) if clean_str(v).lower().startswith("looking for")]
        for c, _ in hdrs:
            loc = clean_str(tgrid[r - 1][c] if r > 0 and c < len(tgrid[r - 1]) else None) or "In-Game Trade"
            for rr in range(r + 1, min(len(tgrid), r + 6)):
                want = clean_str(tgrid[rr][c] if c < len(tgrid[rr]) else None)
                give = clean_str(tgrid[rr][c + 4] if c + 4 < len(tgrid[rr]) else None) or clean_str(tgrid[rr][c + 3] if c + 3 < len(tgrid[rr]) else None)
                if not want and not give:
                    break
                if want.lower().startswith("looking for") or give.lower() == "reward":
                    break
                if want and give:
                    encounters.append({
                        "location": title_case(loc) if loc.isupper() else loc,
                        "method": "In-Game Trade",
                        "time": "All",
                        "pokemon": give,
                        "speciesId": resolve_species_id(give, species_lookup),
                        "notes": f"Trade your {want} for {give}",
                    })

    # 9. Gifts
    ws = wb["Gifts"]
    grows = list(ws.iter_rows(values_only=True))
    gift_loc = "Gift"
    for row in grows:
        vals = [clean_str(x) for x in row if clean_str(x)]
        if len(vals) == 1 and vals[0].isupper() and len(vals[0]) > 3:
            gift_loc = title_case(vals[0])
            continue
        if vals and vals[0].upper() == "POKEMON":
            continue
        mon = clean_str(row[3] if len(row) > 3 else None)
        req = clean_str(row[4] if len(row) > 4 else None)
        info = clean_str(row[8] if len(row) > 8 else None)
        if mon and req and mon != "???":
            encounters.append({
                "location": gift_loc,
                "method": "Gift",
                "time": "All",
                "pokemon": mon,
                "speciesId": resolve_species_id(mon, species_lookup),
                "notes": f"{req} {info}".strip(),
            })

    # 10. Mystery Gifts
    ws = wb["Mystery Gifts"]
    for row in ws.iter_rows(min_row=15, values_only=True):
        mon = clean_str(row[3] if len(row) > 3 else None)
        code = clean_str(row[5] if len(row) > 5 else None)
        info = clean_str(row[7] if len(row) > 7 else None)
        if mon and code:
            encounters.append({
                "location": "Pokémon Center (Red Nurse)",
                "method": "Mystery Gift",
                "time": "All",
                "pokemon": mon,
                "speciesId": resolve_species_id(mon, species_lookup),
                "code": code,
                "notes": info or "Post-League Mystery Gift code",
            })

    # 11. Unobtainables
    unobtainables: list[str] = []
    ws = wb["Unobtainables"]
    for row in ws.iter_rows(min_row=4, values_only=True):
        mon = clean_str(row[3] if len(row) > 3 else None)
        if mon:
            unobtainables.append(mon)

    wb.close()
    return encounters, unobtainables


def parse_items_guide(move_lookup: dict[str, int]) -> dict[str, Any]:
    wb = openpyxl.load_workbook(RAW / "items_tms_tutors_4_1.xlsx", read_only=True, data_only=True)

    # TMs & HMs (use resolve_move_id so Supercell Slam / Draining Kiss link!)
    tms: list[dict[str, Any]] = []
    ws = wb["TMs & HMs"]
    for row in ws.iter_rows(min_row=2, values_only=True):
        tm_num = clean_str(row[0] if len(row) > 0 else None)
        move = clean_str(row[2] if len(row) > 2 else None) or clean_str(row[1] if len(row) > 1 else None)
        loc = clean_str(row[4] if len(row) > 4 else None) or clean_str(row[3] if len(row) > 3 else None)
        if tm_num and move:
            label = f"HM{tm_num}" if tm_num.upper().startswith("HM") else (tm_num if tm_num.upper().startswith("TM") else f"TM{tm_num.zfill(3)}")
            tms.append({"tm": label, "move": move, "moveId": resolve_move_id(move, move_lookup), "location": loc})

    # Move Tutors (cost is in column 13!)
    tutors: list[dict[str, Any]] = []
    ws = wb["Move Tutors"]
    cur_tutor: dict[str, Any] | None = None
    for row in ws.iter_rows(min_row=6, values_only=True):
        loc = clean_str(row[0] if len(row) > 0 else None)
        npc = clean_str(row[2] if len(row) > 2 else None)
        mv = clean_str(row[7] if len(row) > 7 else None) or clean_str(row[5] if len(row) > 5 else None)
        cost = clean_str(row[13] if len(row) > 13 else None) or clean_str(row[11] if len(row) > 11 else None)
        if loc or npc:
            if cur_tutor and cur_tutor["moves"]:
                tutors.append(cur_tutor)
            cur_tutor = {"location": loc.replace("\n", " "), "npc": npc.replace("\n", " "), "moves": [], "cost": cost or ""}
        if mv and cur_tutor is not None:
            cur_tutor["moves"].append({"name": mv, "moveId": resolve_move_id(mv, move_lookup)})
        if cost and cur_tutor is not None and not cur_tutor["cost"]:
            cur_tutor["cost"] = cost
    if cur_tutor and cur_tutor["moves"]:
        tutors.append(cur_tutor)

    # Overworld Items (split combined cells like "Gardevoirite\nCameruptite")
    overworld: list[dict[str, Any]] = []
    ws = wb["Overworld Items"]
    cur_area = "General"
    for row in ws.iter_rows(min_row=2, values_only=True):
        area_hdr = clean_str(row[1] if len(row) > 1 else None)
        item = clean_str(row[3] if len(row) > 3 else None)
        loc = clean_str(row[5] if len(row) > 5 else None)
        if area_hdr and not item:
            cur_area = area_hdr
            continue
        if item and loc:
            for part in [p.strip() for p in item.split("\n") if p.strip()]:
                m = re.match(r"^(.*?)\s*\[([^\]]+)\]\s*$", part)
                qty = m.group(2) if m else ""
                item_clean = m.group(1).strip() if m else part
                overworld.append({"item": item_clean, "qty": qty or None, "location": f"{cur_area} — {loc}", "category": cur_area})

    # Include HMs (HM01–HM07) from Overworld Items inside the TMs & HMs list so both the guide and tracker include them
    existing_tm_codes = {t["tm"].upper() for t in tms}
    hm_entries: list[dict[str, Any]] = []
    for ov in overworld:
        hm_match = re.match(r"^HM\s*0*(\d+)\s*[-–—]\s*(.+)$", ov["item"], re.IGNORECASE)
        if not hm_match:
            continue
        hm_num = hm_match.group(1).zfill(2)
        hm_label = f"HM{hm_num}"
        if hm_label in existing_tm_codes:
            continue
        hm_move = hm_match.group(2).strip()
        existing_tm_codes.add(hm_label)
        hm_entries.append({
            "tm": hm_label,
            "move": hm_move,
            "moveId": resolve_move_id(hm_move, move_lookup),
            "location": ov["location"].replace("\n", " "),
        })
    hm_entries.sort(key=lambda x: x["tm"])
    tms.extend(hm_entries)

    # Mega Stones
    mega_stones: list[dict[str, Any]] = []
    ws = wb["Mega Stones"]
    mgrid = list(ws.iter_rows(values_only=True))
    for r in range(len(mgrid)):
        row = mgrid[r]
        for c, val in enumerate(row):
            txt = clean_str(val)
            if txt and re.search(r"(ite|ite [XY]|Orb)$", txt) and len(txt) < 28 and " " not in txt[:5]:
                loc = clean_str(mgrid[r + 1][max(0, c - 1)] if r + 1 < len(mgrid) and max(0, c - 1) < len(mgrid[r + 1]) else None)
                if not loc:
                    loc = clean_str(mgrid[r + 1][c] if r + 1 < len(mgrid) and c < len(mgrid[r + 1]) else None)
                if loc:
                    note = None
                    if txt in ("Charizardite X", "Charizardite Y"):
                        note = "Swapped with the other Charizardite in Hardcore Mode"
                    elif txt in ("Gardevoirite", "Cameruptite"):
                        note = "Swapped with Gardevoirite/Cameruptite in Hardcore Mode"
                    mega_stones.append({"item": txt, "location": loc, "category": "Mega Stone", "note": note})

    # Z-Crystals
    z_crystals: list[dict[str, Any]] = []
    ws = wb["Z-Crystals"]
    for row in ws.iter_rows(min_row=3, values_only=True):
        zc = clean_str(row[3] if len(row) > 3 else None)
        loc = clean_str(row[5] if len(row) > 5 else None)
        if zc and loc:
            z_crystals.append({"item": zc, "location": loc, "category": "Z-Crystal"})

    # Shops (shared stop-word tuple so CORNER stops Dept. Store Roof)
    SHOP_KW = ("CITY", "TOWN", "DEPT", "ISLAND", "MART", "MANSION", "GATE", "CORNER", "CAFE", "ROAD", "HOUSE", "GYM", "LAB", "SILPH", "LEAGUE", "DOJO", "HQ", "TUNNEL", "STORE")
    shops: list[dict[str, Any]] = []
    ws = wb["Shops"]
    sgrid = list(ws.iter_rows(values_only=True))
    shop_map: dict[tuple[int, int], dict[str, Any]] = {}
    for r in range(len(sgrid)):
        row = sgrid[r]
        for c in range(len(row)):
            txt = clean_str(row[c])
            if txt and txt.isupper() and len(txt) >= 5 and any(k in txt for k in SHOP_KW):
                items_found: list[str] = []
                for rr in range(r + 1, min(len(sgrid), r + 42)):
                    nxt = clean_str(sgrid[rr][c] if c < len(sgrid[rr]) else None)
                    nxt2 = clean_str(sgrid[rr][c + 1] if c + 1 < len(sgrid[rr]) else None)
                    cand = nxt2 or nxt
                    if cand and cand.isupper() and len(cand) >= 5 and any(k in cand for k in SHOP_KW):
                        break
                    if cand and len(cand) < 48 and not cand.startswith("http"):
                        items_found.append(cand)
                if items_found:
                    shop_map[(r, c)] = {"shop": title_case(txt), "items": items_found}
    shops = list(shop_map.values())

    # Care Packages
    care_packages: list[dict[str, Any]] = []
    ws = wb["Care Packages"]
    cgrid = list(ws.iter_rows(values_only=True))
    cur_pkg: dict[str, Any] | None = None
    for row in cgrid[17:]:
        c4 = clean_str(row[4] if len(row) > 4 else None)
        if c4 and c4.isupper() and len(c4) > 3:
            if cur_pkg and cur_pkg["items"]:
                care_packages.append(cur_pkg)
            cur_pkg = {"milestone": title_case(c4), "items": []}
            continue
        if cur_pkg is not None:
            for v in row:
                it = clean_str(v)
                if it and "[" in it and "]" in it:
                    cur_pkg["items"].append(it)
    if cur_pkg and cur_pkg["items"]:
        care_packages.append(cur_pkg)

    # Other Useful Items (catch headings like "NUGGETS -Sell for money." and "TERRAIN SEEDS")
    useful_items: list[dict[str, Any]] = []
    ws = wb["Other Useful Items"]
    ugrid = list(ws.iter_rows(values_only=True))
    cur_h = None
    cur_cols: dict[int, dict[str, Any]] = {}
    for row in ugrid:
        c2 = clean_str(row[2] if len(row) > 2 else None)
        if c2 and (("-" in c2 and c2.split("-", 1)[0].strip().isupper()) or (c2.isupper() and len(c2) > 5)):
            if cur_h:
                useful_items.append({"heading": cur_h, "groups": list(cur_cols.values())})
            cur_h = c2
            cur_cols = {}
            continue
        if cur_h:
            for c, v in enumerate(row):
                t = clean_str(v)
                if not t:
                    continue
                if t.isupper() and len(t) > 2:
                    cur_cols[c] = {"label": title_case(t), "items": []}
                elif c in cur_cols:
                    cur_cols[c]["items"].append(t)
    if cur_h:
        useful_items.append({"heading": cur_h, "groups": list(cur_cols.values())})

    wb.close()
    return {
        "tms": tms,
        "tutors": tutors,
        "overworld": overworld,
        "megaStones": mega_stones,
        "zCrystals": z_crystals,
        "shops": shops,
        "carePackages": care_packages,
        "usefulItems": useful_items,
    }


def parse_wonder_eggs(species_lookup: dict[str, int]) -> dict[str, Any]:
    wb = openpyxl.load_workbook(RAW / "wonder_eggs_4_1.xlsx", read_only=True, data_only=True)
    info = [clean_str(r[1]) for r in wb["Info"].iter_rows(values_only=True) if len(r) > 1 and clean_str(r[1])]
    grid = list(wb["List of Pokémon"].iter_rows(values_only=True))
    pools: list[dict[str, Any]] = []
    hdr_row = grid[2] if len(grid) > 2 else []
    for c, name in [(c, clean_str(v).replace("\n", " ")) for c, v in enumerate(hdr_row) if clean_str(v)]:
        mons = []
        for r in range(3, len(grid)):
            mon = clean_str(grid[r][c + 1] if c + 1 < len(grid[r]) else None) or clean_str(grid[r][c] if c < len(grid[r]) else None)
            if mon:
                mons.append({"name": mon, "speciesId": resolve_species_id(mon, species_lookup)})
        if mons:
            pools.append({"name": title_case(name), "pokemon": mons})
    wb.close()
    return {"info": info, "pools": pools}


def parse_restrictions() -> dict[str, Any]:
    wb = openpyxl.load_workbook(RAW / "hardcore_4_1.xlsx", read_only=True, data_only=True)
    grid = list(wb["Main"].iter_rows(values_only=True))

    def cell(r: int, c: int) -> str:
        return clean_str(grid[r][c]) if 0 <= r < len(grid) and 0 <= c < len(grid[r]) else ""

    general = [cell(r, 4) for r in range(9, 41) if cell(r, 4)]

    ability_changes: list[dict[str, str]] = []
    pokemon_ability_changes: list[dict[str, str]] = []
    banned_abilities: list[str] = []

    # Table 1 (cols 0..6 -> arrow -> replacement)
    last_repl_left = ""
    last_repl_right = ""
    for r in range(101, 136):
        row = grid[r] if r < len(grid) else []
        arrow_l = next((c for c, v in enumerate(row) if clean_str(v) == "->" and c < 12), None)
        if arrow_l is not None and arrow_l + 1 < len(row):
            repl = clean_str(row[arrow_l + 1])
            if repl:
                last_repl_left = repl
        for c in range(0, 6):
            v = cell(r, c)
            if v and v not in ("->", "BANNED", "CHANGE"):
                ability_changes.append({"banned": v, "replacement": last_repl_left or "Changed"})
                break

        # Table 2 (cols 16 -> col 20 '->' -> col 21 replacement!)
        ab2 = cell(r, 16)
        arr2 = cell(r, 20)
        rep2 = cell(r, 21)
        if arr2 == "->" and rep2:
            last_repl_right = rep2
        if ab2 and ab2 not in ("->", "BANNED", "CHANGE"):
            if rep2:
                ability_changes.append({"banned": ab2, "replacement": rep2})
            elif last_repl_right and r <= 130:
                ability_changes.append({"banned": ab2, "replacement": last_repl_right})
            else:
                banned_abilities.append(ab2)

        # Table 3: Pokémon-specific overrides (cols 30 -> 35)
        sp_b = cell(r, 30)
        sp_c = cell(r, 35)
        if sp_b and sp_c:
            pokemon_ability_changes.append({"target": sp_b, "replacement": sp_c})
        elif sp_b and "keeps" in sp_b.lower():
            pokemon_ability_changes.append({"target": sp_b, "replacement": "Unchanged"})

    banned_moves_map: dict[str, list[str]] = {
        "Physical": [],
        "Special": [],
        "Setup": [],
        "Terrain / Weather": [],
        "Hazards": [],
        "Other": [],
    }
    for r in range(139, len(grid)):
        phys = cell(r, 4)
        if phys:
            banned_moves_map["Physical" if r <= 147 else "Terrain / Weather"].append(phys)
        spec = cell(r, 10)
        if spec:
            banned_moves_map["Special" if r <= 147 else "Hazards"].append(spec)
        setup = cell(r, 17)
        if setup and setup.upper() != "SET UP":
            banned_moves_map["Setup"].append(setup)
        other = cell(r, 23)
        if other and other.upper() != "OTHER":
            banned_moves_map["Other"].append(other.replace("\n", " "))

    allowed_toxic_seed = [
        cell(r, c) for r in range(141, len(grid)) for c in (32, 38, 44, 50, 56) if cell(r, c)
    ]

    wb.close()
    return {
        "generalChanges": general,
        "abilityChanges": ability_changes,
        "pokemonAbilityChanges": pokemon_ability_changes,
        "bannedAbilities": sorted(set(banned_abilities)),
        "bannedMoves": [{"category": k, "moves": v} for k, v in banned_moves_map.items() if v],
        "bannedPokemon": allowed_toxic_seed,
    }


def main() -> None:
    OUT_DATA.mkdir(parents=True, exist_ok=True)
    raw_dex = load_pokedex_js()
    saved_sprites = extract_sprites(raw_dex.get("sprites", {}))

    raw_types = raw_dex["types"]
    raw_moves = raw_dex["moves"]
    raw_abilities = raw_dex["abilities"]
    raw_items = raw_dex["items"]
    raw_egg_groups = raw_dex["eggGroups"]
    raw_tm_moves = raw_dex["tmMoves"]
    raw_tutor_moves = raw_dex["tutorMoves"]
    raw_species = raw_dex["species"]

    types = [{"id": int(k), "name": v["name"], "color": v["color"], "matchup": v["matchup"]} for k, v in raw_types.items()]
    types.sort(key=lambda t: t["name"])

    evo_md = (RAW / "evolutions_4_1.md").read_text(encoding="utf-8")
    followers_md, followers_list, follower_items, follower_npcs = parse_followers_md()
    level_caps, secret_codes, emulators, external_links = parse_useful_links_md()
    changelog_41_md = (RAW / "changelog_4_1.md").read_text(encoding="utf-8")
    changelog_40_md = (RAW / "changelog_up_to_4_0.md").read_text(encoding="utf-8")
    restrictions = parse_restrictions()

    # Moves
    moves_list: list[dict[str, Any]] = []
    move_lookup: dict[str, int] = {}
    banned_move_lookup: dict[str, str] = {}
    for bm in restrictions["bannedMoves"]:
        for mv in bm["moves"]:
            clean_mv = re.sub(r"\s*\([^)]*\)\s*", "", mv).strip()
            banned_move_lookup[norm_key(clean_mv)] = bm["category"]

    for k, v in raw_moves.items():
        mid = int(k)
        name = clean_str(v.get("name", ""))
        desc = MOVE_DESC_FIXES.get(mid, clean_str(v.get("description", "")))
        if (
            not name
            or name.startswith("-")
            or name.lower() == "placeholder"
            or re.match(r"^Z-Move\s+\d+$", name, re.I)
            or (mid >= 901 and "dynamax move" in desc.lower())
        ):
            continue
        moves_list.append({
            "id": mid,
            "name": name,
            "power": int(v.get("power", 0)),
            "type": int(v.get("type", 0)),
            "accuracy": int(v.get("accuracy", 0)),
            "pp": int(v.get("pp", 0)),
            "secondaryEffectChance": int(v.get("secondaryEffectChance", 0)),
            "priority": int(v.get("priority", 0)),
            "split": int(v.get("split", 0)),
            "description": desc,
            "restrictedBanned": banned_move_lookup.get(norm_key(name)),
        })
        move_lookup[norm_key(name)] = mid
    moves_list.sort(key=lambda m: m["name"])

    items_guide = parse_items_guide(move_lookup)
    moves_by_id = {m["id"]: m for m in moves_list}
    for tm in items_guide["tms"]:
        mid = tm.get("moveId")
        if mid and mid in moves_by_id:
            moves_by_id[mid]["tm"] = tm["tm"]
            moves_by_id[mid]["tmLocation"] = tm["location"]
    for tut in items_guide["tutors"]:
        for mv in tut["moves"]:
            mid = mv.get("moveId")
            if mid and mid in moves_by_id:
                moves_by_id[mid].setdefault("tutorLocations", []).append({
                    "location": tut["location"],
                    "npc": tut["npc"],
                    "cost": tut.get("cost", ""),
                })

    # Abilities (index ALL secondary names in v["names"] and fix typos/spacing!)
    abilities_list: list[dict[str, Any]] = []
    ability_lookup: dict[str, int] = {}
    banned_ab_set = {norm_key(x) for x in restrictions["bannedAbilities"]}
    changed_ab_map = {norm_key(x["banned"]): x["replacement"] for x in restrictions["abilityChanges"]}
    for k, v in raw_abilities.items():
        aid = int(k)
        raw_names = [clean_str(n) for n in v.get("names", []) if clean_str(n)]
        if not raw_names or raw_names[0].startswith("-") or raw_names[0].lower() in ("placeholder", "none", "blank"):
            continue
        names = [ABILITY_DISPLAY_FIXES.get(n, n) for n in raw_names]
        aliases = names[1:]
        r_status = None
        r_repl = None
        for nm in raw_names + names:
            nk = norm_key(nm)
            if nk in changed_ab_map:
                r_status, r_repl = "changed", changed_ab_map[nk]
                break
            if nk in banned_ab_set:
                r_status = "banned"
        abilities_list.append({
            "id": aid,
            "name": names[0],
            "aliases": aliases if aliases else None,
            "description": clean_str(v.get("description", "")),
            "restrictedStatus": r_status,
            "restrictedReplacement": r_repl,
        })
        for nm in raw_names + names:
            ability_lookup[norm_key(nm)] = aid
    abilities_list.sort(key=lambda a: a["name"])

    items_list = [
        {"id": int(k), "name": clean_str(v.get("name", "")), "description": clean_str(v.get("description", "")), "slug": slugify(clean_str(v.get("name", "")))}
        for k, v in raw_items.items()
        if clean_str(v.get("name", "")) and not clean_str(v.get("name", "")).startswith("-")
    ]

    follower_set = {norm_key(f) for f in followers_list}

    species_list: list[dict[str, Any]] = []
    pre_evo_map: dict[int, int] = {}
    for k, v in raw_species.items():
        sid = int(k)
        raw_name = clean_str(v.get("name", ""))
        raw_key = clean_str(v.get("key", raw_name))
        if not raw_name or raw_name.startswith("-"):
            continue
        stats = list(v.get("stats", [0, 0, 0, 0, 0, 0]))
        display_name, form_label = format_display_name(raw_key, raw_name)
        key_low = raw_key.lower()
        is_sevii = "sevii" in key_low
        is_mega = "mega" in key_low or "primal" in key_low
        is_regional = any(r in key_low for r in ("-alola", "-galar", "-hisui", "-paldea", "-sevii"))
        abs_raw = v.get("abilities", [])
        abilities_out: list[dict[str, Any]] = []
        seen_a = set()
        # In rr_pokedex data.js, slot order is [Hidden, Primary Normal, Secondary Normal]
        slot_order = [1, 2, 0] if len(abs_raw) >= 3 else list(range(len(abs_raw)))
        for slot in slot_order:
            ab = abs_raw[slot]
            aid = int(ab[0]) if isinstance(ab, (list, tuple)) else int(ab)
            avar = int(ab[1]) if isinstance(ab, (list, tuple)) and len(ab) > 1 else 0
            if aid and (aid, avar) not in seen_a and aid in raw_abilities:
                seen_a.add((aid, avar))
                ab_entry: dict[str, Any] = {"id": aid, "hidden": slot == 0}
                ab_names = raw_abilities[aid].get("names", [])
                if avar and avar < len(ab_names) and clean_str(ab_names[avar]):
                    ab_entry["name"] = ABILITY_DISPLAY_FIXES.get(clean_str(ab_names[avar]), clean_str(ab_names[avar]))
                abilities_out.append(ab_entry)
        egs = []
        for eg in v.get("eggGroup", []):
            egn = raw_egg_groups.get(eg, "")
            if egn and egn != "None" and egn not in egs:
                egs.append(egn)
        h_items = []
        for hi in v.get("items", []):
            if hi and hi in raw_items:
                hn = clean_str(raw_items[hi].get("name", ""))
                if hn and hn not in h_items:
                    h_items.append(hn)
        tm_mids = [int(raw_tm_moves[i]) for i in v.get("tmMoves", []) if raw_tm_moves.get(i) in moves_by_id]
        tut_mids = [int(raw_tutor_moves[i]) for i in v.get("tutorMoves", []) if raw_tutor_moves.get(i) in moves_by_id]
        egg_mids = [int(mid) for mid in v.get("eggMoves", []) if int(mid) in moves_by_id]
        lvl_moves = [[int(m), int(lv)] for m, lv in v.get("levelupMoves", []) if int(m) in moves_by_id]
        evos_out = []
        for evo in v.get("evolutions", []):
            if len(evo) >= 3 and evo[2] in raw_species:
                tid = int(evo[2])
                tkey = clean_str(raw_species[tid].get("key", raw_species[tid].get("name", "")))
                evos_out.append({
                    "targetId": tid,
                    "targetName": tkey,
                    "methodText": decode_evo_method(evo, raw_types, raw_items, raw_moves, raw_species),
                })
                pre_evo_map.setdefault(tid, sid)

        species_list.append({
            "id": sid,
            "key": raw_key,
            "name": raw_name,
            "displayName": display_name,
            "dexId": int(v.get("dexID", sid)),
            "form": form_label,
            "isSevii": is_sevii,
            "isMega": is_mega,
            "isRegional": is_regional,
            "stats": stats,
            "bst": sum(stats),
            "types": [int(t) for t in v.get("type", [])],
            "abilities": abilities_out,
            "eggGroups": egs,
            "heldItems": h_items,
            "levelupMoves": lvl_moves,
            "tmMoves": sorted(set(tm_mids)),
            "tutorMoves": sorted(set(tut_mids)),
            "eggMoves": sorted(set(egg_mids)),
            "evolutions": evos_out,
            "ancestorId": int(v["ancestor"]) if v.get("ancestor") else sid,
            "spriteId": sid if sid in saved_sprites else None,
            "follower": norm_key(raw_key) in follower_set or norm_key(display_name) in follower_set,
        })

    for s in species_list:
        if s["id"] in pre_evo_map:
            s["preEvoId"] = pre_evo_map[s["id"]]

    species_list.sort(key=lambda s: (s["dexId"], s["isMega"], s["isRegional"], s["id"]))
    species_lookup = build_name_lookup(species_list)

    locations, unobtainables = parse_locations(species_lookup)
    unob_keys = {norm_key(u) for u in unobtainables}
    for s in species_list:
        if norm_key(s["key"]) in unob_keys or norm_key(s["displayName"]) in unob_keys:
            s["unobtainable"] = True

    wonder_eggs = parse_wonder_eggs(species_lookup)

    boss_tabs = [
        "Kanto Leaders", "Kanto Rematch", "Johto Leaders", "Rivals",
        "Team Rocket", "Mini Bosses", "Optional Bosses", "Indigo League", "Postgame",
    ]
    all_bosses: list[dict[str, Any]] = []
    trainer_order: list[dict[str, Any]] = []

    for mode, fname in [("default", "default_bosses_4_1.xlsx"), ("hardcore", "hardcore_4_1.xlsx")]:
        wb = openpyxl.load_workbook(RAW / fname, read_only=True, data_only=True)
        if "Trainer Order" in wb.sheetnames:
            t_ord = parse_trainer_order(wb["Trainer Order"])
            for item in t_ord:
                item["mode"] = mode
            trainer_order.extend(t_ord)
        for tab in boss_tabs:
            if tab in wb.sheetnames:
                parsed = parse_boss_sheet(wb[tab], tab, mode, species_lookup, move_lookup, ability_lookup)
                all_bosses.extend(parsed)
                print(f"  [{mode}] {tab}: {len(parsed)} boss entries")
        wb.close()

    guides = {
        "levelCaps": level_caps,
        "secretCodes": secret_codes,
        "emulators": emulators,
        "externalLinks": external_links,
        "evolutionChangesMd": evo_md,
        "followerGuideMd": followers_md,
        "followers": followers_list,
        "followerItems": follower_items,
        "followerNpcs": follower_npcs,
        "changelog41Md": changelog_41_md,
        "changelogUpTo40Md": changelog_40_md,
    }

    def dump(name: str, obj: Any) -> None:
        p = OUT_DATA / name
        p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"Wrote {p.name} ({p.stat().st_size / 1024:.1f} KB)")

    dump("pokedex.json", species_list)
    dump("moves.json", moves_list)
    dump("abilities.json", abilities_list)
    dump("items.json", items_list)
    dump("types.json", types)
    dump("bosses.json", {"bosses": all_bosses, "trainerOrder": trainer_order})
    dump("locations.json", {"encounters": locations, "unobtainables": unobtainables})
    dump("items_guide.json", items_guide)
    dump("wonder_eggs.json", wonder_eggs)
    dump("restrictions.json", restrictions)
    dump("guides.json", guides)

    # Validation summary
    unres_moves = sorted(set(mv for b in all_bosses for m in b["team"] for mv, mid in zip(m["moves"], m["moveIds"]) if mid is None))
    unres_abs = sorted(set(m["ability"] for b in all_bosses for m in b["team"] if m["abilityId"] is None))
    unres_tms = [t["tm"] + " " + t["move"] for t in items_guide["tms"] if t["moveId"] is None]
    reward_trades = [e for e in locations if e["pokemon"].lower() == "reward"]
    print(f"\nDONE! species={len(species_list)}, moves={len(moves_list)}, abilities={len(abilities_list)}, bosses={len(all_bosses)}, locations={len(locations)}, tms={len(items_guide['tms'])}, tutors_with_cost={sum(1 for t in items_guide['tutors'] if t.get('cost'))}/{len(items_guide['tutors'])}")
    print(f"QA: unres_boss_moves={len(unres_moves)} {unres_moves[:10]}")
    print(f"QA: unres_boss_abilities={len(unres_abs)} {unres_abs[:15]}")
    print(f"QA: unres_tms={len(unres_tms)} {unres_tms}")
    print(f"QA: bogus_reward_trades={len(reward_trades)}")


if __name__ == "__main__":
    main()
