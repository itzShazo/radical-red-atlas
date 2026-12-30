#!/usr/bin/env python3
"""
Reusable sync script to export the latest Pokémon Radical Red v4.1 docs
from Google Drive and the Radical-Red-Pokedex v4.1 dataset into raw_docs/.

Requires:
  - gdrive CLI on PATH (authenticated)
  - git (for cloning/pulling JwowSquared/Radical-Red-Pokedex)
  - python3 with openpyxl

Usage:
  python3 scripts/sync_drive.py
  python3 scripts/build_data.py
"""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw_docs"
POKEDEX_DIR = RAW / "rr_pokedex"

DRIVE_EXPORTS = [
    # Text Docs -> Markdown
    ("15q2O-OgtaqucghOEINeefYYWu8mAepuXLCOt6_yHnyc", "changelog_4_1.md", "md"),
    ("1Iudi1QxBSHOH-jhVrNF-IdaK_ixqbmacvgMmBce8n1c", "changelog_up_to_4_0.md", "md"),
    ("1hJCmOWxWA3H70S5zCHuEMNlsQEQL22IiOEAJoFpfEwM", "evolutions_4_1.md", "md"),
    ("1KiFBB3d4sI6SY77fdTwDuj7aWze-F5jcz6kfYfgVWB0", "followers_4_1.md", "md"),
    ("1XvSoU-3V9AbrQf5MpSv67RbRh7XDYOM2pJogWibgV4A", "useful_links_4_1.md", "md"),
    # Spreadsheets -> XLSX
    ("1ES8L4OzeJ8rCuMWFNvrDaZKArqR7Vys2ytFxjx2pbwE", "default_bosses_4_1.xlsx", "xlsx"),
    ("1jDbKFA30xo8csPHZNLtsmqs781bW_Xb9mKoPYyE6KK8", "hardcore_4_1.xlsx", "xlsx"),
    ("15mUFUcN8250hRL7iUOJPX0s1rMcgVuJPuHANioL4o2o", "locations_4_1.xlsx", "xlsx"),
    ("16vBrWJDrsw5QsZyiJjD8ACH7079ZCkQ5BaPtioJOPTk", "items_tms_tutors_4_1.xlsx", "xlsx"),
    ("1gI9y4aSvrQpQmJHvuPcGXN0BhwPugWOaDz3CFvQ0jdM", "wonder_eggs_4_1.xlsx", "xlsx"),
]


def run(cmd: list[str]) -> None:
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, check=True)


def main() -> int:
    RAW.mkdir(parents=True, exist_ok=True)
    for file_id, filename, fmt in DRIVE_EXPORTS:
        out_path = RAW / filename
        run(["gdrive", "readonly", "export", file_id, str(out_path), "--format", fmt])

    if not POKEDEX_DIR.exists():
        run([
            "git", "clone", "--depth=1",
            "https://github.com/JwowSquared/Radical-Red-Pokedex.git",
            str(POKEDEX_DIR),
        ])
    else:
        run(["git", "-C", str(POKEDEX_DIR), "pull", "--ff-only"])

    print(f"Synced all sources into {RAW}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
