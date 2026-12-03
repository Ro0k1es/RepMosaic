#!/usr/bin/env python3
"""Extract offline nutrition records from the pinned EveryDay Food meals.json."""

import json
import math
import re
import sys
from pathlib import Path

from pypinyin import Style, lazy_pinyin


ROOT = Path(__file__).resolve().parent.parent
UPSTREAM = "Jiayu-zheng1/EveryDay_Food@02a54789f23bad9790d5c66b8cc10916e084afa8"
OUT = ROOT / "src" / "data" / "everyday_food.json"
STAPLE = re.compile(r"炒饭|盖饭|焖饭|拌饭|煲仔饭|饭团|粥$|面$|米[粉线]$|凉皮$|河粉$|夹馍$|饺[子]?$|馄饨$|包子$|生煎包$|烧[麦卖]$|馒头$|吐司$")
DRINK = re.compile(r"奶茶$|豆浆$|咖啡$|果汁$|奶昔$|特调$|柠檬茶$|拿铁$")


def category_for(name, category):
    if DRINK.search(name):
        return "饮料"
    if STAPLE.search(name):
        return "主食"
    return "菜肴" if category == "home" else "零食"


def extract(meals):
    result = []
    for meal in meals:
        if meal["category"] not in {"home", "snack", "bakery"}:
            continue
        name = meal["name"].strip()
        serving = meal["servingSize"]
        grams = serving["amount"]
        if serving["unit"] != "g" or not 10 <= grams <= 1000:
            continue

        kcal = meal["kcal"] * 100 / grams
        nutrients = [meal["per100g"][field] for field in ("protein", "carbs", "fat")]
        if not 0 < kcal <= 900 or not all(math.isfinite(n) and 0 <= n <= 100 for n in nutrients):
            continue
        if sum(nutrients) > 100:
            continue
        protein, carbs, fat = nutrients
        if abs(kcal - (protein * 4 + carbs * 4 + fat * 9)) > max(12, kcal * 0.12):
            continue
        result.append([
            meal["id"], name, category_for(name, meal["category"]), grams,
            round(kcal, 1), round(protein, 1), round(carbs, 1), round(fat, 1),
        ])
    return result


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python3 scripts/build_everyday_food_db.py path/to/meals.json")
    meals = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    foods = extract(meals)
    if not foods or len({row[0] for row in foods}) != len(foods):
        raise SystemExit("Expected a nonempty dataset with unique recipe IDs")
    characters = sorted({c for row in foods for c in row[1] if "\u4e00" <= c <= "\u9fff"})
    initials = {}
    for character in characters:
        initial = lazy_pinyin(character, style=Style.FIRST_LETTER)[0]
        if re.fullmatch("[a-z]", initial):
            initials[character] = initial

    header = json.dumps({"source": UPSTREAM, "pinyin": initials}, ensure_ascii=False)
    rows = ",\n".join("    " + json.dumps(row, ensure_ascii=False) for row in foods)
    OUT.write_text(header[:-1] + ',\n  "foods": [\n' + rows + "\n  ]\n}\n", encoding="utf-8")
    print(f"{len(foods)} eligible recipes from {len(meals)} upstream rows")


if __name__ == "__main__":
    main()
