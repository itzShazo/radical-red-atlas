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
from pathlib import Path
from typing import Any

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw_docs"
OUT_DATA = ROOT / "public" / "data"
OUT_SPRITES = ROOT / "public" / "sprites"

FORM_ALIASES = {
    "-a": "alola",
    "-alolan": "alola",
    "-alola": "alola",
    "-g": "galar",
    "-galarian": "galar",
    "-galar": "galar",
    "-h": "hisui",
    "-hisuian": "hisui",
    "-hisui": "hisui",
    "-p": "paldea",
    "-paldean": "paldea",
    "-paldea": "paldea",
    "-s": "sevii",
    "-seviian": "sevii",
    "-sevii": "sevii",
    "-megax": "mega-x",
    "-mega x": "mega-x",
    "-megay": "mega-y",
    "-mega y": "mega-y",
    "-w": "wash",
    "-wellspring": "wellspring",
    "-hearthflame": "hearthflame",
    "-cornerstone": "cornerstone",
    "-m": "male",
    "-f": "female",
}

STAT_KEYS = {"HP": "hp", "ATK": "atk", "DEF": "def", "SPA": "spa", "SPD": "spd", "SPE": "spe"}

ITEM_ALIASES = {
    "well. mask": "Wellspring Mask",
    "hearth. mask": "Hearthflame Mask",
    "corner. mask": "Cornerstone Mask",
    "h. duty boots": "Heavy-Duty Boots",
    "heavy duty boots": "Heavy-Duty Boots",
    "booster e.": "Booster Energy",
    "l. orb": "Life Orb",
    "c. band": "Choice Band",
    "c. specs": "Choice Specs",
    "c. scarf": "Choice Scarf",
    "f. sash": "Focus Sash",
    "a. vest": "Assault Vest",
    "w. policy": "Weakness Policy",
    "t. spray": "Throat Spray",
    "b. herb": "Booster Herb",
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
    "disarmvoice": "disarmingvoice",
    "doubleibash": "doubleironbash",
    "dragonhamm": "dragonhammer",
    "drainingkiss": "drainingkiss",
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
    "supercellslam": "supercellslam",
    "surgstrikes": "surgingstrikes",
    "thousarrows": "thousandarrows",
    "thundkick": "thunderouskick",
    "watershurik": "watershuriken",
}


def resolve_move_id(name: str, move_lookup: dict[str, int]) -> int | None:
    nk = norm_key(name)
    if nk in move_lookup:
        return move_lookup[nk]
    if nk.startswith("hp"):
        return move_lookup.get("hiddenpower")
    mapped = MOVE_ALIASES.get(nk)
    if mapped and mapped in move_lookup:
        return move_lookup[mapped]
    return None

SPOILER_CATEGORIES = {"Indigo League", "Postgame", "Johto Leaders", "Kanto Rematch"}


def clean_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, datetime.datetime):
        # Excel converts "2-4" level ranges into dates like 2021-02-04
        return f"{val.month}-{val.day}"
    if isinstance(val, float):
        if val.is_integer():
            return str(int(val))
        return f"{val:g}"
    s = str(val).replace("\xa0", " ")
    s = re.sub(r"_x[0-9a-fA-F]{4}_", "", s).strip()
    return re.sub(r"[ \t]+", " ", s)


def fmt_rate(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, (int, float)):
        if 0 < val <= 1:
            pct = val * 100
            return f"{pct:g}%"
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
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def format_display_name(raw_key: str, base_name: str) -> tuple[str, str | None]:
    k = raw_key or base_name
    if k == base_name:
        return base_name, None
    # e.g. "Doduo-Sevii" -> ("Doduo (Sevii)", "Sevii")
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
    with open(path, "r", encoding="utf-8") as f:
        return ast.literal_eval(f.read())


def extract_sprites(sprites_dict: dict[Any, str]) -> set[int]:
    OUT_SPRITES.mkdir(parents=True, exist_ok=True)
    saved: set[int] = set()
    for k, v in sprites_dict.items():
        if not isinstance(k, int):
            continue
        if not isinstance(v, str) or not v.startswith("data:image/png;base64,"):
            continue
        b64 = v.split(",", 1)[1]
        raw = base64.b64decode(b64)
        (OUT_SPRITES / f"{k}.png").write_bytes(raw)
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
        # common form shorthand
        k = s["key"].lower()
        for suf, repl in [("-alola", "a"), ("-galar", "g"), ("-hisui", "h"), ("-paldea", "p"), ("-sevii", "s")]:
            if k.endswith(suf):
                base = k[: -len(suf)]
                lookup.setdefault(norm_key(f"{base}-{repl}"), s["id"])
                lookup.setdefault(norm_key(f"{repl}-{base}"), s["id"])
        if "-mega" in k:
            lookup.setdefault(norm_key(k.replace("-mega-x", "-megax").replace("-mega-y", "-megay")), s["id"])
    # Extra manual aliases used in spreadsheets
    manual = {
        "nidoranm": "Nidoran-M",
        "nidoranf": "Nidoran-F",
        "farfetchdg": "Farfetchd-Galar",
        "farfetchdgalar": "Farfetchd-Galar",
        "mrmimeg": "Mr. Mime-Galar",
        "mrrime": "Mr. Rime",
        "sirfetchd": "Sirfetchd",
        "ogerponw": "Ogerpon-Wellspring",
        "ogerponh": "Ogerpon-Hearthflame",
        "ogerponc": "Ogerpon-Cornerstone",
        "calyrexice": "Calyrex-Ice",
        "calyrexshadow": "Calyrex-Shadow",
        "urshifurapid": "Urshifu-Rapid-Strike",
        "urshifuss": "Urshifu",
        "urshifurs": "Urshifu-Rapid-Strike",
        "rotomw": "Rotom-Wash",
        "rotomh": "Rotom-Heat",
        "rotomc": "Rotom-Mow",
        "rotomf": "Rotom-Frost",
        "rotoms": "Rotom-Fan",
        "lycanrocmid": "Lycanroc",
        "lycanrocmidnight": "Lycanroc-Midnight",
        "lycanrocdusk": "Lycanroc-Dusk",
        "toxtricityamped": "Toxtricity",
        "toxtricitylowkey": "Toxtricity-Low-Key",
        "indeedeem": "Indeedee",
        "indeedeef": "Indeedee-F",
        "basculegionm": "Basculegion",
        "basculegionf": "Basculegion-F",
        "taurospcombat": "Tauros-Paldea-Combat",
        "taurospblaze": "Tauros-Paldea-Blaze",
        "taurospaqua": "Tauros-Paldea-Aqua",
        "taurosc": "Tauros-Paldea-Combat",
        "taurosb": "Tauros-Paldea-Blaze",
        "taurosa": "Tauros-Paldea-Aqua",
        "zygarde50": "Zygarde",
        "zygarde10": "Zygarde-10%",
        "zygardecomplete": "Zygarde-Complete",
        "miniorcore": "Minior",
        "mimikyu": "Mimikyu",
        "eiscue": "Eiscue",
        "darmanitang": "Darmanitan-Galar",
        "darmanitanz": "Darmanitan-Zen",
        "flabebe": "Flabebe",
        "type:null": "Type: Null",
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
        "shaynminsky": "Shaymin-Sky",
        "shayminsky": "Shaymin-Sky",
        "giratinao": "Giratina-Origin",
        "dialgao": "Dialga-Origin",
        "palkiao": "Palkia-Origin",
        "ursalunabm": "Ursaluna-Bloodmoon",
        "ursalunabloodmoon": "Ursaluna-Bloodmoon",
        "palafinh": "Palafin-Hero",
        "gimmighoulroaming": "Gimmighoul",
        "dudunsparce": "Dudunsparce",
        "maushold": "Maushold",
        "tatsugiri": "Tatsugiri",
        "squawkabilly": "Squawkabilly",
        "charizardmegax": "Charizard-Mega-X",
        "charizardmegay": "Charizard-Mega-Y",
        "mewtwomegax": "Mewtwo-Mega-X",
        "mewtwomegay": "Mewtwo-Mega-Y",
        "necrozmadm": "Necrozma-Dusk-Mane",
        "necrozmadw": "Necrozma-Dawn-Wings",
        "necrozmaultra": "Necrozma-Ultra",
        "doduosevii": "Doduo-Sevii",
        "dodriosevii": "Dodrio-Sevii",
        "mantykesevii": "Mantyke-Sevii",
        "mantinesevii": "Mantine-Sevii",
        "teddiursasevii": "Teddiursa-Sevii",
        "ursaringsevii": "Ursaring-Sevii",
        "feebassevii": "Feebas-Sevii",
        "miloticsevii": "Milotic-Sevii",
        "carnivinesevii": "Carnivine-Sevii",
        "blitzlesevii": "Blitzle-Sevii",
        "zebstrikasevii": "Zebstrika-Sevii",
        "claunchersevii": "Clauncher-Sevii",
        "clawitzersevii": "Clawitzer-Sevii",
        "noibatsevii": "Noibat-Sevii",
        "noivernsevii": "Noivern-Sevii",
        "dhelmisesevii": "Dhelmise-Sevii",
        "wishiwashisevii": "Wishiwashi-Sevii",
        "sizzlipedesevii": "Sizzlipede-Sevii",
        "centiskorchsevii": "Centiskorch-Sevii",
        "centiskorchseviimega": "Centiskorch-Sevii-Mega",
        "nymblesevii": "Nymble-Sevii",
        "lokixsevii": "Lokix-Sevii",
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
    s = raw.strip()
    s = re.sub(r"\s*\([^)]*\)\s*", " ", s).strip()
    nk = norm_key(s)
    if nk in lookup:
        return lookup[nk]
    # Try stripping trailing gender or symbol
    s2 = re.sub(r"[*†‡]+$", "", s).strip()
    nk2 = norm_key(s2)
    if nk2 in lookup:
        return lookup[nk2]
    # Try swapping prefix/suffix e.g. "Alolan Vulpix" -> "Vulpix-Alola"
    m = re.match(r"^(Alolan?|Galarian?|Hisuian?|Paldean?|Seviian?|Mega)\s+(.+)$", s2, re.I)
    if m:
        form = m.group(1).lower().rstrip("n")
        if form == "sevii":
            form = "sevii"
        rest = m.group(2)
        nk3 = norm_key(f"{rest}-{form}")
        if nk3 in lookup:
            return lookup[nk3]
    # Fallback base name before dash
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
            items = [x.strip() for x in line.strip()[2:].split(",")]
            for it in items:
                it_clean = re.sub(r"\\(.)", r"\1", it).strip()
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


def parse_useful_links_md() -> tuple[list[dict], list[dict], list[dict]]:
    text = (RAW / "useful_links_4_1.md").read_text(encoding="utf-8")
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
                "name": c4.title() if c4.isupper() else c4,
                "location": loc.title() if loc.isupper() else loc,
                "levelCap": cap,
                "optional": optional,
            })
            i += 2
            continue
        i += 1
    return order


def parse_boss_sheet(ws, category: str, mode: str, species_lookup: dict[str, int], move_lookup: dict[str, int], ability_lookup: dict[str, int]) -> list[dict[str, Any]]:
    grid = list(ws.iter_rows(values_only=True))
    nrows = len(grid)
    bosses: list[dict[str, Any]] = []

    def cell(r: int, c: int) -> str:
        if r < 0 or r >= nrows:
            return ""
        row = grid[r]
        if c < 0 or c >= len(row):
            return ""
        return clean_str(row[c])

    # Find every row where col 4 (index 4) has "BASE STATS" or repeats across cols 4,9,14,19,24,29
    base_rows: list[int] = []
    for r in range(nrows):
        if any(cell(r, c).upper() == "BASE STATS" for c in (4, 9, 14, 19, 24, 29)):
            base_rows.append(r)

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
        # Scan upwards from br (up to 16 rows) to find trainer label in col 2 (C)
        # and species header row (usually br - 12)
        trainer_label = ""
        species_row = -1
        for dr in range(8, 16):
            cand = br - dr
            if cand < 0:
                break
            c2 = cell(cand, 2)
            # Check if row has species names in col 4, 9, etc.
            has_mon = bool(cell(cand, 4))
            if c2 and not c2.upper().startswith("(!)") and "BATTLE EFFECT" not in c2.upper() and "SPEED STAT" not in c2.upper() and "BASE STATS" not in c2.upper():
                if not trainer_label:
                    trainer_label = c2
                if has_mon and species_row == -1:
                    species_row = cand
            elif has_mon and species_row == -1 and dr >= 10:
                # Could be a continuation row
                lv_cand = cell(cand + 1, 4)
                if lv_cand and (re.match(r"^\d+(\.\d+)?$", lv_cand) or "highest" in lv_cand.lower() or "lv" in lv_cand.lower()):
                    species_row = cand

        if species_row == -1:
            species_row = br - 12
        if not trainer_label:
            # Check slightly wider range
            for cand in range(max(0, species_row - 2), min(nrows, br)):
                c2 = cell(cand, 2)
                if c2 and "BASE STATS" not in c2.upper() and "SPEED" not in c2.upper():
                    trainer_label = c2
                    break

        lines = [ln.strip() for ln in trainer_label.replace("\r", "").split("\n") if ln.strip()]
        display_name = " ".join(lines).title() if lines else f"{category} #{idx + 1}"
        # Keep acronyms uppercase
        display_name = re.sub(r"\b(S\.S\.|M\.|Iv|Ii|Iii|Vs\.?|Ex|Mt\.)\b", lambda m: m.group(0).upper(), display_name)
        name_short = lines[-1].title() if lines else display_name

        # Detect slot columns by scanning for BASE STATS across row br
        team: list[dict[str, Any]] = []
        slot_cols = [c for c in range(len(grid[br])) if cell(br, c).upper() == "BASE STATS"]
        for c in slot_cols:
            sp_name = cell(species_row, c)
            if not sp_name or sp_name.upper() in ("BASE STATS", "SPEED STAT:"):
                continue
            level = cell(species_row + 1, c)
            # Dynamically find Nature / Ability / Item / Moves between species_row+2 and br-1
            mid_vals: list[tuple[int, str]] = []
            for mr in range(species_row + 2, br):
                v = cell(mr, c)
                if v:
                    mid_vals.append((mr, v))
            nature = ""
            ability = ""
            item = ""
            moves: list[str] = []
            if len(mid_vals) >= 3:
                # Typically: Nature, Ability, Item, Move1..Move4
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
            ab_primary = ability.split("/")[0].strip()
            ab_id = ability_lookup.get(norm_key(ab_primary))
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
        bosses.append({
            "id": uid,
            "mode": mode,
            "category": category,
            "name": name_short,
            "displayName": display_name,
            "subtitle": sub or None,
            "battleEffect": eff or None,
            "spoiler": category in SPOILER_CATEGORIES or "giovanni" in display_name.lower() and "cerulean" in display_name.lower(),
            "team": team,
        })
    return bosses


def parse_locations(species_lookup: dict[str, int]) -> tuple[list[dict[str, Any]], list[str]]:
    wb = openpyxl.load_workbook(RAW / "locations_4_1.xlsx", read_only=True, data_only=True)
    encounters: list[dict[str, Any]] = []

    # 1. Grass & Caves (horizontal blocks, Day rows 3-16, Night rows 18-31)
    ws = wb["Grass & Caves"]
    grid = list(ws.iter_rows(values_only=True))

    def gcell(r: int, c: int) -> Any:
        if 0 <= r < len(grid) and 0 <= c < len(grid[r]):
            return grid[r][c]
        return None

    for block_header_row, time_label, end_row in [(2, "Day", 16), (17, "Night", 31)]:
        if block_header_row >= len(grid):
            continue
        hdr_row = grid[block_header_row]
        for c, val in enumerate(hdr_row):
            loc_name = clean_str(val)
            if not loc_name or loc_name.lower() in ("pokémon", "pokemon", "rarity", "level"):
                continue
            # Check row below has Rarity / Pokémon / Level around c-1, c, c+2
            rarity_c = c - 1 if clean_str(gcell(block_header_row + 1, c - 1)).lower() == "rarity" else None
            if rarity_c is None:
                continue
            lvl_c = rarity_c + 3
            mon_c = rarity_c + 2
            for rr in range(block_header_row + 2, end_row + 1):
                rate = gcell(rr, rarity_c)
                mon = clean_str(gcell(rr, mon_c))
                if not mon:
                    mon = clean_str(gcell(rr, mon_c - 1))
                lvl = clean_str(gcell(rr, lvl_c))
                if mon and rate is not None:
                    encounters.append({
                        "location": loc_name.title() if loc_name.isupper() else loc_name,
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
        if 0 <= r < len(fgrid) and 0 <= c < len(fgrid[r]):
            return fgrid[r][c]
        return None

    for r in range(len(fgrid)):
        # Find header rows containing "Rarity"
        rarity_cols = [c for c in range(len(fgrid[r])) if clean_str(fcell(r, c)).lower() == "rarity"]
        if not rarity_cols:
            continue
        # Detect method label scanning left/up
        method_label = ""
        for dr in range(0, 2):
            for cc in range(0, 6):
                t = clean_str(fcell(r - dr, cc)).upper()
                if any(k in t for k in ("OLD ROD", "GOOD ROD", "SUPER ROD", "SURFING")):
                    method_label = t.title()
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
                        "location": loc_name.title() if loc_name.isupper() else loc_name,
                        "method": method_label,
                        "time": "All",
                        "pokemon": mon,
                        "speciesId": resolve_species_id(mon, species_lookup),
                        "rarity": fmt_rate(rate),
                        "level": lvl,
                    })

    # 3. Safari Zone
    ws = wb["Safari Zone"]
    sgrid = list(ws.iter_rows(values_only=True))
    zone_name = "Safari Zone"
    for r in range(len(sgrid)):
        row = sgrid[r]
        first_vals = [clean_str(x) for x in row if clean_str(x)]
        if len(first_vals) == 1 and "ZONE" in first_vals[0].upper():
            zone_name = f"Safari Zone — {first_vals[0].title()}"
            continue
        rarity_cols = [c for c, v in enumerate(row) if clean_str(v).lower() == "rarity"]
        if not rarity_cols:
            continue
        for idx_c, rc in enumerate(rarity_cols):
            tod_hdr = clean_str(sgrid[r - 1][rc + 1] if r > 0 and rc + 1 < len(sgrid[r - 1]) else "")
            tod = "Night" if "NIGHT" in tod_hdr.upper() else "Day" if "DAY" in tod_hdr.upper() else ("Day" if idx_c == 0 else "Night")
            for rr in range(r + 1, min(len(sgrid), r + 15)):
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
                        "method": "Safari Zone",
                        "time": tod,
                        "pokemon": mon,
                        "speciesId": resolve_species_id(mon, species_lookup),
                        "rarity": fmt_rate(rate),
                        "level": lvl,
                    })

    # 4. Raid Dens
    ws = wb["Raid Dens"]
    rgrid = list(ws.iter_rows(values_only=True))
    cur_loc = ""
    cur_stars = ""
    for r in range(len(rgrid)):
        row = rgrid[r]
        c2 = clean_str(row[2] if len(row) > 2 else None)
        if c2.startswith("--") or (" -- " in c2):
            m = re.match(r"^[-\s]*(.+?)[-\s]*(★+)?$", c2)
            cur_loc = (m.group(1).strip() if m else c2).title()
            cur_stars = m.group(2) if m and m.group(2) else ""
            # Next row has species names in cols 2, 7, 12, 17, 22...
            if r + 1 < len(rgrid):
                mon_row = rgrid[r + 1]
                for c, val in enumerate(mon_row):
                    mon = clean_str(val)
                    if not mon or mon.lower() in ("drops:", "%", "rarity", "pp up", "reward", "???") or re.match(r"^\d+(\.\d+)?%?$", mon):
                        continue
                    drops: list[dict[str, str]] = []
                    # Check drops starting at r+3 in col c+1 and rate in c+3
                    for dr in range(r + 3, min(len(rgrid), r + 18)):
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
                        "drops": drops[:12],
                    })

    # 5. Fossils
    ws = wb["Fossils"]
    fgrid = list(ws.iter_rows(values_only=True))
    for r in range(len(fgrid)):
        row = fgrid[r]
        shard_cols = [(c, clean_str(v)) for c, v in enumerate(row) if "SHARD" in clean_str(v).upper() and len(clean_str(v)) < 20]
        if shard_cols and r > 8:
            for c, shard in shard_cols:
                for rr in range(r + 1, len(fgrid)):
                    mon = clean_str(fgrid[rr][c] if c < len(fgrid[rr]) else None)
                    if mon:
                        encounters.append({
                            "location": "Vermilion City (Fan Club)",
                            "method": "Fossil",
                            "time": "All",
                            "pokemon": mon,
                            "speciesId": resolve_species_id(mon, species_lookup),
                            "notes": f"Trade 1 {shard.title()}",
                        })

    # 6. Statics & Special Pokemon
    ws = wb["Statics & Special Pokemon"]
    for row in ws.iter_rows(min_row=5, values_only=True):
        mon = clean_str(row[3] if len(row) > 3 else None) or clean_str(row[2] if len(row) > 2 else None)
        loc = clean_str(row[5] if len(row) > 5 else None) or clean_str(row[4] if len(row) > 4 else None)
        if mon and loc and mon.upper() not in ("POKEMON", "POKÉMON"):
            encounters.append({
                "location": loc.split(" - ")[-1].split(".")[0].strip()[:60] if "Lv." in loc else loc[:60],
                "method": "Static / Special",
                "time": "All",
                "pokemon": mon,
                "speciesId": resolve_species_id(mon, species_lookup),
                "notes": loc,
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
            shard_headers = {c: s.title() for c, s in found_shards}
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
            for c, v in enumerate(row):
                txt = clean_str(v)
                if txt and len(txt) < 28 and resolve_species_id(txt, species_lookup):
                    encounters.append({
                        "location": "Celadon Game Corner",
                        "method": "Game Corner",
                        "time": "All",
                        "pokemon": txt,
                        "speciesId": resolve_species_id(txt, species_lookup),
                    })

    # 8. Trades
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
                if want and give:
                    encounters.append({
                        "location": loc.title() if loc.isupper() else loc,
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
    for r in range(len(grows)):
        row = grows[r]
        vals = [clean_str(x) for x in row if clean_str(x)]
        if len(vals) == 1 and vals[0].isupper() and len(vals[0]) > 3:
            gift_loc = vals[0].title()
            continue
        if vals and vals[0].upper() == "POKEMON":
            continue
        mon = clean_str(row[3] if len(row) > 3 else None)
        req = clean_str(row[4] if len(row) > 4 else None)
        info = clean_str(row[8] if len(row) > 8 else None)
        if mon and req:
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

    # TMs & HMs
    tms: list[dict[str, Any]] = []
    ws = wb["TMs & HMs"]
    for row in ws.iter_rows(min_row=2, values_only=True):
        tm_num = clean_str(row[0] if len(row) > 0 else None)
        move = clean_str(row[2] if len(row) > 2 else None) or clean_str(row[1] if len(row) > 1 else None)
        loc = clean_str(row[4] if len(row) > 4 else None) or clean_str(row[3] if len(row) > 3 else None)
        if tm_num and move:
            label = f"HM{tm_num}" if tm_num.upper().startswith("HM") else (tm_num if tm_num.upper().startswith("TM") else f"TM{tm_num.zfill(3)}")
            tms.append({"tm": label, "move": move, "moveId": move_lookup.get(norm_key(move)), "location": loc})

    # Move Tutors
    tutors: list[dict[str, Any]] = []
    ws = wb["Move Tutors"]
    cur_tutor: dict[str, Any] | None = None
    for row in ws.iter_rows(min_row=6, values_only=True):
        loc = clean_str(row[0] if len(row) > 0 else None)
        npc = clean_str(row[2] if len(row) > 2 else None)
        mv = clean_str(row[7] if len(row) > 7 else None) or clean_str(row[5] if len(row) > 5 else None)
        cost = clean_str(row[11] if len(row) > 11 else None)
        if loc or npc:
            if cur_tutor and cur_tutor["moves"]:
                tutors.append(cur_tutor)
            cur_tutor = {"location": loc.replace("\n", " "), "npc": npc.replace("\n", " "), "moves": [], "cost": cost or ""}
        if mv and cur_tutor is not None:
            cur_tutor["moves"].append({"name": mv, "moveId": move_lookup.get(norm_key(mv))})
        if cost and cur_tutor is not None and not cur_tutor["cost"]:
            cur_tutor["cost"] = cost
    if cur_tutor and cur_tutor["moves"]:
        tutors.append(cur_tutor)

    # Overworld Items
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
            m = re.match(r"^(.*?)\s*\[([^\]]+)\]\s*$", item)
            qty = m.group(2) if m else ""
            item_clean = m.group(1).strip() if m else item
            overworld.append({"item": item_clean, "qty": qty or None, "location": f"{cur_area} — {loc}", "category": cur_area})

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

    # Shops
    shops: list[dict[str, Any]] = []
    ws = wb["Shops"]
    sgrid = list(ws.iter_rows(values_only=True))
    # Detect shop blocks horizontally & vertically by finding bold uppercase titles
    shop_map: dict[tuple[int, int], dict[str, Any]] = {}
    for r in range(len(sgrid)):
        row = sgrid[r]
        for c in range(len(row)):
            txt = clean_str(row[c])
            if txt and txt.isupper() and len(txt) >= 5 and any(k in txt for k in ("CITY", "TOWN", "DEPT", "ISLAND", "MART", "MANSION", "GATE", "CORNER", "CAFE", "ROAD", "HOUSE", "GYM", "LAB", "SILPH", "LEAGUE", "DOJO", "HQ", "TUNNEL", "STORE")):
                items_found: list[str] = []
                for rr in range(r + 1, min(len(sgrid), r + 42)):
                    nxt = clean_str(sgrid[rr][c] if c < len(sgrid[rr]) else None)
                    nxt2 = clean_str(sgrid[rr][c + 1] if c + 1 < len(sgrid[rr]) else None)
                    cand = nxt2 or nxt
                    if cand and cand.isupper() and len(cand) >= 5 and any(k in cand for k in ("CITY", "TOWN", "DEPT", "ISLAND", "MART", "STORE")):
                        break
                    if cand and len(cand) < 48 and not cand.startswith("http"):
                        items_found.append(cand)
                if items_found:
                    shop_map[(r, c)] = {"shop": txt.title(), "items": items_found}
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
            cur_pkg = {"milestone": c4.title(), "items": []}
            continue
        if cur_pkg is not None:
            for c in range(len(row)):
                it = clean_str(row[c])
                if it and "[" in it and "]" in it:
                    cur_pkg["items"].append(it)
    if cur_pkg and cur_pkg["items"]:
        care_packages.append(cur_pkg)

    # Other Useful Items
    useful_items: list[dict[str, Any]] = []
    ws = wb["Other Useful Items"]
    ugrid = list(ws.iter_rows(values_only=True))
    cur_h = None
    cur_cols: dict[int, dict[str, Any]] = {}
    for row in ugrid:
        c2 = clean_str(row[2] if len(row) > 2 else None)
        if c2 and " - " in c2:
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
                    cur_cols[c] = {"label": t.title(), "items": []}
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
    ws_info = wb["Info"]
    info = [clean_str(r[1]) for r in ws_info.iter_rows(values_only=True) if len(r) > 1 and clean_str(r[1])]
    ws = wb["List of Pokémon"]
    grid = list(ws.iter_rows(values_only=True))
    pools: list[dict[str, Any]] = []
    hdr_row = grid[2] if len(grid) > 2 else []
    pool_cols = [(c, clean_str(v).replace("\n", " ")) for c, v in enumerate(hdr_row) if clean_str(v)]
    for c, name in pool_cols:
        mons: list[dict[str, Any]] = []
        for r in range(3, len(grid)):
            mon = clean_str(grid[r][c + 1] if c + 1 < len(grid[r]) else None) or clean_str(grid[r][c] if c < len(grid[r]) else None)
            if mon:
                mons.append({"name": mon, "speciesId": resolve_species_id(mon, species_lookup)})
        if mons:
            pools.append({"name": name.title(), "pokemon": mons})
    wb.close()
    return {"info": info, "pools": pools}


def parse_restrictions() -> dict[str, Any]:
    wb = openpyxl.load_workbook(RAW / "hardcore_4_1.xlsx", read_only=True, data_only=True)
    ws = wb["Main"]
    grid = list(ws.iter_rows(values_only=True))

    def cell(r: int, c: int) -> str:
        if 0 <= r < len(grid) and 0 <= c < len(grid[r]):
            return clean_str(grid[r][c])
        return ""

    general: list[str] = []
    for r in range(9, 41):
        t = cell(r, 4)
        if t:
            general.append(t)

    ability_changes: list[dict[str, str]] = []
    banned_abilities: list[str] = []
    # General banned -> replacement table (R101-R135)
    last_repl = ""
    for r in range(101, 136):
        b = cell(r, 1) or cell(r, 0)
        # actual cols based on inspection: R102 col 2/3 banned? check dynamically
        row = grid[r] if r < len(grid) else []
        arrow_c = next((c for c, v in enumerate(row) if clean_str(v) == "->" and c < 10), None)
        if arrow_c is not None and arrow_c + 1 < len(row):
            repl = clean_str(row[arrow_c + 1])
            if repl:
                last_repl = repl
        # Find left-side ability names
        for c in range(0, 6):
            v = cell(r, c)
            if v and v not in ("->", "BANNED", "CHANGE"):
                ability_changes.append({"banned": v, "replacement": last_repl or "Changed"})
                break
        # Right-side banned abilities (~cols 11..20)
        for c in range(11, 19):
            v = cell(r, c)
            if v and v not in ("->", "BANNED", "CHANGE"):
                banned_abilities.append(v)
                break
        # Specific Pokémon overrides (col 30 -> col 35)
        sp_b = cell(r, 30)
        sp_c = cell(r, 35)
        if sp_b and sp_c:
            ability_changes.append({"banned": sp_b, "replacement": sp_c})
        elif sp_b and "keeps" in sp_b.lower():
            ability_changes.append({"banned": sp_b, "replacement": "Unchanged"})

    # Banned Moves (R139-R185)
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
            if r <= 147:
                banned_moves_map["Physical"].append(phys)
            elif r >= 149:
                banned_moves_map["Terrain / Weather"].append(phys)
        spec = cell(r, 10)
        if spec:
            if r <= 147:
                banned_moves_map["Special"].append(spec)
            elif r >= 149:
                banned_moves_map["Hazards"].append(spec)
        setup = cell(r, 17)
        if setup and setup.upper() != "SET UP":
            banned_moves_map["Setup"].append(setup)
        other = cell(r, 23)
        if other and other.upper() != "OTHER":
            banned_moves_map["Other"].append(other.replace("\n", " "))

    allowed_toxic_seed: list[str] = []
    for r in range(141, len(grid)):
        for c in (32, 38, 44, 50, 56):
            v = cell(r, c)
            if v:
                allowed_toxic_seed.append(v)

    wb.close()
    return {
        "generalChanges": general,
        "abilityChanges": ability_changes,
        "bannedAbilities": sorted(set(banned_abilities)),
        "bannedMoves": [{"category": k, "moves": v} for k, v in banned_moves_map.items() if v],
        "bannedPokemon": allowed_toxic_seed,  # Note: labeled as Toxic & Leech Seed Allowed Subpar Pokémon in UI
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

    types = [
        {"id": int(k), "name": v["name"], "color": v["color"], "matchup": v["matchup"]}
        for k, v in raw_types.items()
    ]
    types.sort(key=lambda t: t["name"])

    # Parse markdown guides + restrictions + items + locations + eggs first so we can enrich cross-references
    evo_md = (RAW / "evolutions_4_1.md").read_text(encoding="utf-8")
    followers_md, followers_list, follower_items, follower_npcs = parse_followers_md()
    level_caps, secret_codes, emulators, external_links = parse_useful_links_md()
    changelog_41_md = (RAW / "changelog_4_1.md").read_text(encoding="utf-8")
    changelog_40_md = (RAW / "changelog_up_to_4_0.md").read_text(encoding="utf-8")
    restrictions = parse_restrictions()

    # Build moves & lookup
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
        if not name or name.startswith("-"):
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
            "description": clean_str(v.get("description", "")),
            "restrictedBanned": banned_move_lookup.get(norm_key(name)),
        })
        move_lookup[norm_key(name)] = mid
    moves_list.sort(key=lambda m: m["name"])

    # Items guide (TMs, tutors, overworld, mega stones, z-crystals, shops, care packages)
    items_guide = parse_items_guide(move_lookup)
    # Cross-attach TM & tutor locations back onto moves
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

    # Build abilities & lookup
    abilities_list: list[dict[str, Any]] = []
    ability_lookup: dict[str, int] = {}
    banned_ab_set = {norm_key(x) for x in restrictions["bannedAbilities"]}
    changed_ab_map = {norm_key(x["banned"]): x["replacement"] for x in restrictions["abilityChanges"]}
    for k, v in raw_abilities.items():
        aid = int(k)
        names = v.get("names", [])
        name = clean_str(names[0] if names else "")
        if not name or name.startswith("-"):
            continue
        nk = norm_key(name)
        r_status = "banned" if nk in banned_ab_set else ("changed" if nk in changed_ab_map else None)
        abilities_list.append({
            "id": aid,
            "name": name,
            "description": clean_str(v.get("description", "")),
            "restrictedStatus": r_status,
            "restrictedReplacement": changed_ab_map.get(nk),
        })
        ability_lookup[nk] = aid
    abilities_list.sort(key=lambda a: a["name"])

    # Items from data.js
    items_list: list[dict[str, Any]] = []
    for k, v in raw_items.items():
        iid = int(k)
        name = clean_str(v.get("name", ""))
        if not name or name.startswith("-"):
            continue
        items_list.append({
            "id": iid,
            "name": name,
            "description": clean_str(v.get("description", "")),
            "slug": slugify(name),
        })

    # Follower lookup
    follower_set = {norm_key(f) for f in followers_list}

    # Build species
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
        for i, ab in enumerate(abs_raw):
            aid = int(ab[0]) if isinstance(ab, (list, tuple)) else int(ab)
            if aid and aid not in seen_a and aid in raw_abilities:
                seen_a.add(aid)
                abilities_out.append({"id": aid, "hidden": i == 2})
        # egg groups
        egs = []
        for eg in v.get("eggGroup", []):
            egn = raw_egg_groups.get(eg, "")
            if egn and egn != "None" and egn not in egs:
                egs.append(egn)
        # held items
        h_items = []
        for hi in v.get("items", []):
            if hi and hi in raw_items:
                hn = clean_str(raw_items[hi].get("name", ""))
                if hn and hn not in h_items:
                    h_items.append(hn)
        # TM / Tutor move IDs resolved via tmMoves / tutorMoves dicts
        tm_mids = []
        for idx_tm in v.get("tmMoves", []):
            mid = raw_tm_moves.get(idx_tm)
            if mid and mid in moves_by_id:
                tm_mids.append(int(mid))
        tut_mids = []
        for idx_tut in v.get("tutorMoves", []):
            mid = raw_tutor_moves.get(idx_tut)
            if mid and mid in moves_by_id:
                tut_mids.append(int(mid))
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
            "ancestorId": int(v["ancestor"]) if "ancestor" in v and v["ancestor"] else sid,
            "spriteId": sid if sid in saved_sprites else None,
            "follower": norm_key(raw_key) in follower_set or norm_key(display_name) in follower_set,
        })

    for s in species_list:
        if s["id"] in pre_evo_map:
            s["preEvoId"] = pre_evo_map[s["id"]]

    species_list.sort(key=lambda s: (s["dexId"], s["isMega"], s["isRegional"], s["id"]))
    species_lookup = build_name_lookup(species_list)

    # Locations & Unobtainables
    locations, unobtainables = parse_locations(species_lookup)
    unob_keys = {norm_key(u) for u in unobtainables}
    for s in species_list:
        if norm_key(s["key"]) in unob_keys or norm_key(s["displayName"]) in unob_keys:
            s["unobtainable"] = True

    # Wonder Eggs
    wonder_eggs = parse_wonder_eggs(species_lookup)

    # Bosses (Default & Hardcore)
    boss_tabs = [
        "Kanto Leaders",
        "Kanto Rematch",
        "Johto Leaders",
        "Rivals",
        "Team Rocket",
        "Mini Bosses",
        "Optional Bosses",
        "Indigo League",
        "Postgame",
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

    print(f"\nDONE! species={len(species_list)}, moves={len(moves_list)}, abilities={len(abilities_list)}, bosses={len(all_bosses)}, locations={len(locations)}, tms={len(items_guide['tms'])}, tutors={len(items_guide['tutors'])}, megaStones={len(items_guide['megaStones'])}")


if __name__ == "__main__":
    main()
