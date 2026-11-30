#!/usr/bin/env python3
"""Anonymize POS seed data for public-safe publish."""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
from pathlib import Path

SITE = "Sample Venue"
AREA = "Demo Floor"
MANAGER = ""

GENERIC_FOOD = [
    "Crispy Bites",
    "Garden Salad",
    "Flatbread Special",
    "Loaded Fries",
    "Share Platter",
    "Spiced Wings",
    "Cheese Melt",
    "Season Bowl",
]
GENERIC_DRINK = [
    "House Lager",
    "Craft Pale",
    "Citrus Spritz",
    "Berry Cooler",
    "Agave Highball",
    "Garden Gin Fizz",
    "Amber Sour",
    "Night Sparkler",
    "Velvet Negroni",
    "Coastal Mule",
    "Orchard Cider",
    "Zero Spritz",
]

MONEY_KEYS = {
    "quantitySold",
    "netValueOfSales",
    "grossSales",
    "discount",
    "valueOfSales",
    "tax",
    "promotion",
    "avgNetPerUnit",
    "shareOfNet",
    "shareOfVolume",
    "productCount",
    "lineItemCount",
    "peopleBooked",
    "avgDrinksPerPerson",
    "totalRevenue",
    "attendees",
}

STRING_REPLACEMENTS = [
    (re.compile(r"Luna Springs", re.I), SITE),
    (re.compile(r"Nightcap", re.I), AREA),
    (re.compile(r"Michael Scott", re.I), MANAGER),
]


def fict_name(original: str, division: str = "", category: str = "") -> str:
    h = int(hashlib.sha256(original.encode()).hexdigest()[:8], 16)
    foodish = (division or "").lower() == "food" or "food" in (category or "").lower()
    pool = GENERIC_FOOD if foodish else GENERIC_DRINK
    return f"{pool[h % len(pool)]} {h % 90 + 10}"


def fict_id(original: str) -> str:
    return f"sample-{hashlib.sha256(original.encode()).hexdigest()[:10]}"


def scramble_num(n, key: str):
    if n is None or isinstance(n, bool) or not isinstance(n, (int, float)):
        return n
    h = int(hashlib.sha256(f"{key}:{n}".encode()).hexdigest()[:6], 16)
    factor = 0.35 + (h % 300) / 1000.0  # 0.35–0.65
    out = abs(float(n)) * factor
    if isinstance(n, int) or float(n).is_integer():
        return max(0, int(round(out)))
    return round(out, 2)


def anon_source(name: str) -> str:
    if not name:
        return name
    h = hashlib.sha256(name.encode()).hexdigest()[:4]
    ext = Path(name).suffix or ".csv"
    return f"sample-export-{h}{ext}"


def rewrite_strings(s: str) -> str:
    out = s
    for pat, rep in STRING_REPLACEMENTS:
        out = pat.sub(rep, out)
    return out


def scramble_share(v, key: str) -> float:
    raw = scramble_num(v if v > 1 else v * 100, key)
    return round(min(0.99, max(0.01, float(raw) / 100.0)), 4)


def walk(obj, path: str = "root") -> None:
    if isinstance(obj, dict):
        if "site" in obj and "area" in obj:
            obj["site"] = SITE
            obj["area"] = AREA
            if "manager" in obj:
                obj["manager"] = MANAGER
            if obj.get("sourceFile"):
                obj["sourceFile"] = anon_source(str(obj["sourceFile"]))
            for k in ("title", "eventName", "dateSelection"):
                if isinstance(obj.get(k), str):
                    obj[k] = rewrite_strings(obj[k])

        if "productName" in obj:
            orig = str(obj["productName"])
            obj["productName"] = fict_name(
                orig, str(obj.get("division", "")), str(obj.get("category", ""))
            )
            oid = obj.get("id")
            if isinstance(oid, str) and not oid.startswith(("june-", "week-", "nov-")):
                obj["id"] = fict_id(orig)

        if isinstance(obj.get("sourceFiles"), dict):
            obj["sourceFiles"] = {
                k: anon_source(str(v)) if v else v for k, v in obj["sourceFiles"].items()
            }

        for k, v in list(obj.items()):
            if k == "name" and isinstance(v, str):
                obj[k] = rewrite_strings(v)
            elif k in MONEY_KEYS and isinstance(v, (int, float)):
                if k.startswith("share"):
                    obj[k] = scramble_share(v, f"{path}.{k}")
                else:
                    obj[k] = scramble_num(v, f"{path}.{k}")
            elif k == "values" and isinstance(v, list):
                obj[k] = [
                    scramble_num(x, f"{path}.values.{i}") if isinstance(x, (int, float)) else x
                    for i, x in enumerate(v)
                ]
            elif k == "areaName" and isinstance(v, str):
                low = v.lower()
                if not v or "nightcap" in low or "luna" in low:
                    obj[k] = AREA
                else:
                    obj[k] = rewrite_strings(v) or AREA
            else:
                walk(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, item in enumerate(obj):
            walk(item, f"{path}[{i}]")


def recompute_shares(dataset: dict) -> None:
    totals = dataset.get("totals") or {}
    total_net = float(totals.get("netValueOfSales") or 0) or 1.0
    total_qty = float(totals.get("quantitySold") or 0) or 1.0
    for key in ("categories", "divisions"):
        for row in dataset.get(key) or []:
            net = float(row.get("netValueOfSales") or 0)
            qty = float(row.get("quantitySold") or 0)
            row["shareOfNet"] = round(net / total_net, 6)
            row["shareOfVolume"] = round(qty / total_qty, 6)


def finalize_week_item(item: dict) -> None:
    if "dataset" not in item:
        return
    recompute_shares(item["dataset"])
    if item.get("name"):
        item["name"] = rewrite_strings(item["name"])
        if not item["name"].startswith("Sample"):
            item["name"] = "Sample · " + item["name"]
    ev = item["dataset"].setdefault("event", {})
    ev["site"] = SITE
    ev["area"] = AREA
    ev["manager"] = MANAGER
    if ev.get("eventName"):
        ev["eventName"] = rewrite_strings(ev["eventName"])
        if not str(ev["eventName"]).startswith("Sample"):
            ev["eventName"] = "Sample · " + ev["eventName"]
    if ev.get("sourceFile"):
        ev["sourceFile"] = anon_source(ev["sourceFile"])


def process_file(path: Path) -> None:
    data = json.loads(path.read_text())
    walk(data)
    if isinstance(data, dict) and "products" in data:
        recompute_shares(data)
        ev = data.setdefault("event", {})
        ev["site"] = SITE
        ev["area"] = AREA
        ev["manager"] = MANAGER
        if ev.get("eventName"):
            ev["eventName"] = rewrite_strings(ev["eventName"])
        if ev.get("sourceFile"):
            ev["sourceFile"] = anon_source(ev["sourceFile"])
    if isinstance(data, list):
        for item in data:
            if isinstance(item, dict) and "dataset" in item:
                finalize_week_item(item)
    path.write_text(json.dumps(data, indent=2) + "\n")
    print("anonymized", path)


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    files = [
        root / "src/data/sales.json",
        root / "src/data/june-week-events.json",
        root / "src/data/nov-week-events.json",
        root / "src/data/brunch-sales-mix.json",
        root / "src/data/cocktails.json",
        root / "src/data/hourly-template.json",
        root / "public/sales.json",
    ]
    for f in files:
        process_file(f)

    r = subprocess.run(
        [
            "rg",
            "-i",
            "luna springs|nightcap|product-1-7|michael scott",
            str(root / "src/data"),
            str(root / "public/sales.json"),
        ],
        capture_output=True,
        text=True,
    )
    print("remaining hits:", r.stdout.strip() or "(none)")


if __name__ == "__main__":
    main()
