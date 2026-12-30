# Radical Red Atlas

A fast, searchable, cross-referenced wiki and Nuzlocke run tracker for **Pokémon Radical Red v4.1**, deployed via GitHub Pages.

**Live Site:** https://itzshazo.github.io/radical-red-atlas/

## Features

- **Global Instant Search (`Ctrl+K` / `/`)** across Pokémon, bosses, locations, moves, abilities, TMs, items, Mega Stones, and secret codes.
- **Full Cross-Referencing** — click any Pokémon, move, ability, item, TM, boss, or location to jump everywhere it appears across the game.
- **Global Difficulty Mode Toggle (`Easy` / `Default` / `Restricted` / `Hardcore`)** — updates level caps, boss rosters, Hardcore item swap notes, and banned moves/abilities site-wide.
- **Pokédex (1,343 v4.1 entries)** — exact Radical Red v4.1 base stats, types, abilities, hidden abilities, learnsets (Level-Up, TM, Tutor, Egg), evolutions, Seviian & Mega forms, defensive matchups, wild locations, and boss appearances.
- **Boss Guide (353 battles across Default & Hardcore)** — ordered categories, EVs, speed stats, battle effects, one-click Showdown export, and late-game/postgame **Spoiler Shield**.
- **Locations & Raid Dens (2,683 encounters)** — Day/Night Grass & Caves, Fishing & Surfing, Safari Zone, Raid Dens with drop tables, Fossils, Trades, Gifts, Mystery Gifts, and Unobtainables.
- **Items, TMs & Move Tutors** — all 120 TMs/HMs, 16 Move Tutors, 62 Mega Stones, 26 Z-Crystals, 442 overworld items, Shops, `SO2Toxic` Care Packages, and Shard farming.
- **Wonder Eggs** — Pewter, Cerulean/Vermilion, Paldean, and Seviian egg pools with type filtering.
- **Guides & Reference** — Level Caps, Hardcore/Restricted Rules & Bans, Secret Codes (with one-click copy), Evolution Changes, Follower Pokémon Guide, Patching/Emulators, and searchable Changelogs.
- **Run / Nuzlocke Tracker** — persisted in `localStorage` with JSON export/import: track level caps, bosses beaten, route encounters (Alive / Boxed / Dead / Missed), TMs, and Mega Stones.
- **Dark / Light Theme** toggle persisted locally.

## Updating the Data from Google Drive

Run the sync & build pipeline whenever the official Radical Red docs are updated:

```bash
# Requires authenticated `gdrive` CLI, `git`, and Python 3 with `openpyxl`
python3 scripts/sync_drive.py
python3 scripts/build_data.py
```

This exports the v4.1 spreadsheets/docs and [`JwowSquared/Radical-Red-Pokedex`](https://github.com/JwowSquared/Radical-Red-Pokedex) into `raw_docs/` (gitignored) and regenerates `public/data/*.json` and `public/sprites/*.png`.

## Local Development

```bash
npm install
npm run dev
npm run build
```

## Credits

- Built from the official Pokémon Radical Red v4.1 documentation (Google Drive) and [`JwowSquared/Radical-Red-Pokedex`](https://github.com/JwowSquared/Radical-Red-Pokedex).
- Item icons fetched from PokéAPI sprites with graceful text fallback.
- ROM patch files (`.ups`) are intentionally excluded.
