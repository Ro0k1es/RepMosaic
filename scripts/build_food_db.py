#!/usr/bin/env python3
"""Build RepMosaic's standard food table from the bundled MIT-licensed snapshot.

Source snapshot: data/food-composition/fooddb.js
Upstream: Lyylovelove/diet-ai (MIT), derived from
Sanotsu/china-food-composition-data / 《中国食物成分表标准版（第6版）》.

The source file is a flat, ordered array of [name, kcal, protein, carbs, fat].
Its order follows the original food-composition categories. CATEGORY_RANGES
below records those sections so we can attach a coarse app category without
guessing from names.

Outputs:
  src/data/cfct6.json       compact tuples consumed by src/data/fooddb.ts
  src/data/pinyin_extra.json  initials for characters not covered by the
                              hand-maintained map in fooddb.ts

Usage:
  python3 scripts/build_food_db.py
  # optional, for pinyin search over new entries:
  python3 -m pip install pypinyin
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "data" / "food-composition" / "fooddb.js"
OUT = ROOT / "src" / "data" / "cfct6.json"
PINYIN_OUT = ROOT / "src" / "data" / "pinyin_extra.json"

# Inclusive index ranges in the source array. The source is grouped by the
# original table's categories; several categories appear in more than one
# block (dairy, fruit, meat), hence the repeated labels.
CATEGORY_RANGES: list[tuple[int, int, str]] = [
    (0, 8, "奶制品"),
    (9, 34, "坚果"),
    (35, 114, "豆制品"),
    (115, 132, "调味"),  # vegetable oils
    (133, 202, "水果"),
    (203, 210, "奶制品"),  # cream / butter
    (211, 317, "水果"),
    (318, 511, "肉蛋"),  # livestock meat
    (512, 593, "奶制品"),  # milk powder
    (594, 664, "肉蛋"),  # poultry
    (665, 724, "蔬菜"),  # mushrooms / algae
    (725, 845, "蔬菜"),
    (846, 869, "奶制品"),  # cheese
    (870, 1044, "蔬菜"),
    (1045, 1069, "主食"),  # starches / tubers
    (1070, 1097, "肉蛋"),  # eggs
    (1098, 1196, "奶制品"),  # liquid milk
    (1197, 1198, "肉蛋"),  # quail eggs
    (1199, 1308, "主食"),  # grains
    (1309, 1378, "水产"),
    (1379, 1394, "奶制品"),  # yogurt
    (1395, 1568, "水产"),
    (1569, 1587, "其他"),  # traditional medicine / offal; dropped
    (1588, 1594, "调味"),  # animal fats
    (1595, 1595, "坚果"),
    (1596, 1596, "水果"),
    (1597, 1628, "坚果"),
]

# Product/brand rows make search noisy and are not "standard" reference foods.
# Keep generic/representative rows and the curated brand foods already in the
# app; drop the long tail of regional brand samples from the book.
DROP_BRAND = re.compile(r"牌|人乳|婴幼儿")
DAIRY_VARIANT = re.compile(r"（[^）]*，[^）]*）")


def parse_source() -> list[list]:
    text = SOURCE.read_text(encoding="utf-8")
    marker = "var FOOD_DB = "
    start = text.index(marker) + len(marker)
    body = text[start:].strip().rstrip(";")
    data = json.loads(body)
    if not isinstance(data, list) or not data:
        raise SystemExit("unexpected source format")
    return data


def category_map(length: int) -> dict[int, str]:
    mapping: dict[int, str] = {}
    for start, end, category in CATEGORY_RANGES:
        for index in range(start, end + 1):
            if index in mapping:
                raise SystemExit(f"overlapping category ranges at {index}")
            mapping[index] = category
    if set(mapping) != set(range(length)):
        missing = sorted(set(range(length)) - set(mapping))[:10]
        extra = sorted(set(mapping) - set(range(length)))[:10]
        raise SystemExit(f"category ranges do not cover source: missing={missing} extra={extra}")
    return mapping


def clean_name(raw: str) -> tuple[str, list[str]]:
    """Split ［alias］ text out, then make 代表值 qualifiers readable."""
    aliases: list[str] = []
    for group in re.findall(r"［([^］]*)］", raw):
        aliases.extend(x.strip() for x in re.split(r"[、，,；;]", group) if x.strip())

    name = re.sub(r"［[^］]*］", "", raw).strip()
    name = name.replace("（代表值）", "")
    name = re.sub(r"（代表值，", "（", name)
    name = re.sub(r"fat(\d+(?:\.\d+)?)g", r"脂肪\1g", name)
    return name.strip(), aliases


def build_foods(raw_foods: list[list]) -> tuple[list[list], Counter]:
    categories = category_map(len(raw_foods))
    rows: list[list] = []
    skipped: Counter = Counter()
    seen: set[str] = set()

    for index, raw in enumerate(raw_foods):
        name, kcal, protein, carbs, fat = raw
        category = categories[index]
        if category == "其他":
            skipped["other"] += 1
            continue

        display, aliases = clean_name(name)
        if not display:
            skipped["empty"] += 1
            continue
        if DROP_BRAND.search(name):
            skipped["brand"] += 1
            continue
        if category == "奶制品" and DAIRY_VARIANT.search(display) and "代表值" not in name:
            if not display.startswith("炼乳"):
                skipped["dairy_variant"] += 1
                continue
        if display in seen:
            skipped["duplicate"] += 1
            continue
        seen.add(display)

        values = [kcal, protein, carbs, fat]
        if any(not isinstance(v, (int, float)) for v in values):
            raise SystemExit(f"non-numeric macros at {name!r}")
        if kcal <= 0 or kcal > 900 or any(v < 0 or v > 100 for v in values[1:]):
            raise SystemExit(f"implausible values at {name!r}: {values}")

        row = [
            display,
            category,
            round(float(kcal), 1),
            round(float(protein), 1),
            round(float(carbs), 1),
            round(float(fat), 1),
        ]
        if aliases:
            row.append(aliases)
        rows.append(row)

    return rows, skipped


def existing_pinyin_chars() -> set[str]:
    text = (ROOT / "src" / "data" / "fooddb.ts").read_text(encoding="utf-8")
    match = re.search(
        r"const PY_INITIAL_GROUPS: Record<string, string> = \{(.*?)\n\}",
        text,
        re.S,
    )
    if not match:
        return set()
    return set(re.findall(r"[\u4e00-\u9fff]", match.group(1)))


def build_pinyin(foods: list[list]) -> dict[str, str] | None:
    try:
        from pypinyin import Style, lazy_pinyin
    except ImportError:
        print(
            "warning: pypinyin not installed; leaving pinyin_extra.json untouched.\n"
            "         install it with: python3 -m pip install pypinyin",
            file=sys.stderr,
        )
        return None

    known = existing_pinyin_chars()
    chars: set[str] = set()
    for row in foods:
        chars.update(re.findall(r"[\u4e00-\u9fff]", row[0]))
        for alias in row[6] if len(row) > 6 else []:
            chars.update(re.findall(r"[\u4e00-\u9fff]", alias))

    mapping: dict[str, str] = {}
    for char in sorted(chars - known):
        initial = lazy_pinyin(char, style=Style.FIRST_LETTER, errors="ignore")
        if initial and re.fullmatch(r"[a-z]", initial[0]):
            mapping[char] = initial[0]
    return mapping


def main() -> None:
    raw = parse_source()
    foods, skipped = build_foods(raw)
    print(f"source entries: {len(raw)}")
    print(f"kept: {len(foods)}  skipped: {dict(skipped)}")
    print("categories:", dict(Counter(row[1] for row in foods)))

    payload = {
        "source": "Lyylovelove/diet-ai@9cff9c3 (MIT); 中国食物成分表标准版（第6版）整理",
        "foods": foods,
    }
    OUT.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size:,} bytes)")

    pinyin = build_pinyin(foods)
    if pinyin is not None:
        PINYIN_OUT.write_text(
            json.dumps(pinyin, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n",
            encoding="utf-8",
        )
        print(
            f"wrote {PINYIN_OUT.relative_to(ROOT)} "
            f"({len(pinyin)} chars, {PINYIN_OUT.stat().st_size:,} bytes)"
        )


if __name__ == "__main__":
    main()
