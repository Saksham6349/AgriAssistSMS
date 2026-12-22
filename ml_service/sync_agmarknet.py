"""
Live Agmarknet Mandi Price Synchronization Pipeline
Uses the official Government of India Open Data API (data.gov.in):
  Resource ID: 9ef84268-d588-465a-a308-a864a43d0070
  (Current Daily Price of Various Commodities from Various Markets - Mandi)

Set DATA_GOV_IN_API_KEY in your environment to fetch real daily prices.
Without DATA_GOV_IN_API_KEY, this script leaves existing snapshot data untouched
and honestly reports OFFLINE_NO_API_KEY instead of fabricating live prices.

Usage:
  python ml_service/sync_agmarknet.py
  python ml_service/sync_agmarknet.py --daemon --interval 3600
"""

import os
import sys
import json
import time
import datetime
import urllib.request
import urllib.parse
from typing import Dict, List, Any

DIR = os.path.dirname(os.path.abspath(__file__))
MANDI_DATA_FILE = os.path.join(DIR, "mandi_market_data.json")
MANDI_HISTORY_CSV = os.path.join(DIR, "mandi_history.csv")
SYNC_LOG_FILE = os.path.join(DIR, "agmarknet_sync_log.json")

DATA_GOV_RESOURCE_URL = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"

HEADERS = {
    "User-Agent": "AgriAssistSMS/2.0",
    "Accept": "application/json",
}

TARGET_COMMODITIES = [
    {"name": "Paddy (Dhan)", "aliases": ["paddy", "dhan", "rice"], "category": "Cereals", "msp": 2300},
    {"name": "Wheat (Gehun)", "aliases": ["wheat"], "category": "Cereals", "msp": 2275},
    {"name": "Maize (Makka)", "aliases": ["maize"], "category": "Cereals", "msp": 2090},
    {"name": "Cotton (Kapas)", "aliases": ["cotton"], "category": "Commercial", "msp": 7121},
    {"name": "Chickpea (Chana)", "aliases": ["bengal gram", "gram", "chana"], "category": "Pulses", "msp": 5440},
    {"name": "Soybean", "aliases": ["soyabean", "soybean"], "category": "Oilseeds", "msp": 4892},
    {"name": "Mustard (Sarson)", "aliases": ["mustard"], "category": "Oilseeds", "msp": 5650},
    {"name": "Tomato", "aliases": ["tomato"], "category": "Vegetables", "msp": 0},
    {"name": "Onion (Pyaz)", "aliases": ["onion"], "category": "Vegetables", "msp": 0},
    {"name": "Potato (Aloo)", "aliases": ["potato"], "category": "Vegetables", "msp": 0},
]


def _write_json_atomic(path: str, payload: Any) -> None:
    tmp_path = f"{path}.tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    os.replace(tmp_path, path)


def fetch_data_gov_records(api_key: str, limit: int = 500) -> List[Dict[str, Any]]:
    """Fetches real daily mandi arrival records from data.gov.in."""
    params = urllib.parse.urlencode({
        "api-key": api_key,
        "format": "json",
        "limit": str(limit),
    })
    url = f"{DATA_GOV_RESOURCE_URL}?{params}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=15) as res:
        payload = json.loads(res.read().decode("utf-8"))
        return payload.get("records", [])


def _match_commodity(raw_name: str):
    lower = raw_name.strip().lower()
    for item in TARGET_COMMODITIES:
        if any(alias in lower for alias in item["aliases"]):
            return item
    return None


def _load_env_fallback():
    """Loads DATA_GOV_IN_API_KEY from project root .env if not already in environment."""
    if os.getenv("DATA_GOV_IN_API_KEY"):
        return
    env_path = os.path.join(os.path.dirname(DIR), ".env")
    if not os.path.exists(env_path):
        return
    try:
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                stripped = line.strip()
                if stripped.startswith("DATA_GOV_IN_API_KEY="):
                    val = stripped.split("=", 1)[1].strip().strip('"').strip("'")
                    if val:
                        os.environ["DATA_GOV_IN_API_KEY"] = val
                    break
    except Exception:
        pass


def _append_history_csv(records: List[Dict[str, Any]], today_date: str) -> int:
    """Appends real daily data.gov.in mandi rows into mandi_history.csv (deduplicated)."""
    import csv

    header = ["arrival_date", "commodity", "state", "district", "market", "min_price", "modal_price", "max_price"]
    seen = set()
    existing_rows = []

    if os.path.exists(MANDI_HISTORY_CSV):
        try:
            with open(MANDI_HISTORY_CSV, "r", encoding="utf-8", newline="") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    key = (
                        row.get("arrival_date", ""),
                        row.get("commodity", ""),
                        row.get("state", ""),
                        row.get("district", ""),
                        row.get("market", ""),
                    )
                    if key not in seen:
                        seen.add(key)
                        existing_rows.append(row)
        except Exception:
            existing_rows = []

    added = 0
    for rec in records:
        matched = _match_commodity(str(rec.get("commodity", "")))
        if not matched:
            continue
        try:
            modal = float(rec.get("modal_price", 0))
            min_p = float(rec.get("min_price", 0))
            max_p = float(rec.get("max_price", 0))
        except (TypeError, ValueError):
            continue
        if modal <= 0:
            continue

        arr_date = str(rec.get("arrival_date", today_date)).strip()
        state = str(rec.get("state", "")).strip()
        district = str(rec.get("district", "")).strip()
        market = str(rec.get("market", "")).strip()
        key = (arr_date, matched["name"], state, district, market)
        if key in seen:
            continue
        seen.add(key)
        existing_rows.append({
            "arrival_date": arr_date,
            "commodity": matched["name"],
            "state": state,
            "district": district,
            "market": market,
            "min_price": round(min_p),
            "modal_price": round(modal),
            "max_price": round(max_p),
        })
        added += 1

    tmp_csv = f"{MANDI_HISTORY_CSV}.tmp"
    with open(tmp_csv, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=header)
        writer.writeheader()
        writer.writerows(existing_rows)
    os.replace(tmp_csv, MANDI_HISTORY_CSV)
    return added


def scrape_daily_mandi_bulletins() -> Dict[str, Any]:
    """
    Synchronizes real daily Agmarknet prices via the official data.gov.in API.
    If DATA_GOV_IN_API_KEY is not configured, does NOT fabricate live prices.
    """
    _load_env_fallback()
    timestamp = datetime.datetime.now(datetime.timezone.utc).isoformat()
    today_date = datetime.date.today().strftime("%d-%b-%Y")
    api_key = os.getenv("DATA_GOV_IN_API_KEY", "").strip()

    if not api_key:
        report = {
            "sync_id": f"sync_{int(time.time())}",
            "timestamp": timestamp,
            "status": "OFFLINE_NO_API_KEY",
            "portal_connected": False,
            "commodities_synced": 0,
            "total_apmc_mandis": 0,
            "arrival_date": today_date,
            "note": "DATA_GOV_IN_API_KEY is not set. Existing snapshot was left unchanged (register at https://data.gov.in for live Agmarknet API access).",
        }
        _write_json_atomic(SYNC_LOG_FILE, report)
        return report

    try:
        records = fetch_data_gov_records(api_key)
    except Exception as e:
        report = {
            "sync_id": f"sync_{int(time.time())}",
            "timestamp": timestamp,
            "status": "ERROR",
            "portal_connected": False,
            "commodities_synced": 0,
            "total_apmc_mandis": 0,
            "arrival_date": today_date,
            "error": str(e),
        }
        _write_json_atomic(SYNC_LOG_FILE, report)
        return report

    # Group real API rows by target commodity
    grouped: Dict[str, Dict[str, Any]] = {}
    for rec in records:
        matched = _match_commodity(str(rec.get("commodity", "")))
        if not matched:
            continue

        try:
            modal = float(rec.get("modal_price", 0))
            min_p = float(rec.get("min_price", 0))
            max_p = float(rec.get("max_price", 0))
        except (TypeError, ValueError):
            continue

        if modal <= 0:
            continue

        name = matched["name"]
        bucket = grouped.setdefault(name, {
            "crop": name,
            "category": matched["category"],
            "msp": matched["msp"],
            "prices": [],
            "mandis": [],
            "arrival_date": rec.get("arrival_date") or today_date,
        })
        bucket["prices"].append(modal)
        bucket["mandis"].append({
            "state": str(rec.get("state", "")).strip(),
            "district": str(rec.get("district", "")).strip(),
            "mandi": str(rec.get("market", "")).strip(),
            "min_price": round(min_p),
            "modal_price": round(modal),
            "max_price": round(max_p),
            "arrival_date": str(rec.get("arrival_date", today_date)).strip(),
        })

    if not grouped:
        report = {
            "sync_id": f"sync_{int(time.time())}",
            "timestamp": timestamp,
            "status": "LIVE_API_NO_MATCHING_ROWS",
            "portal_connected": True,
            "commodities_synced": 0,
            "total_apmc_mandis": 0,
            "raw_records_fetched": len(records),
            "arrival_date": today_date,
        }
        _write_json_atomic(SYNC_LOG_FILE, report)
        return report

    updated_commodities = []
    total_mandis = 0
    for item in grouped.values():
        avg_modal = round(sum(item["prices"]) / len(item["prices"]))
        mandis = item["mandis"][:25]  # Keep snapshot compact
        total_mandis += len(mandis)
        updated_commodities.append({
            "crop": item["crop"],
            "category": item["category"],
            "msp": item["msp"],
            "base_price": avg_modal,
            "last_synced": timestamp,
            "arrival_date": item["arrival_date"],
            "source": "data.gov.in Agmarknet API (Live)",
            "mandis": mandis,
        })

    _write_json_atomic(MANDI_DATA_FILE, updated_commodities)
    history_rows_added = _append_history_csv(records, today_date)

    sync_report = {
        "sync_id": f"sync_{int(time.time())}",
        "timestamp": timestamp,
        "status": "LIVE_API",
        "portal_connected": True,
        "commodities_synced": len(updated_commodities),
        "total_apmc_mandis": total_mandis,
        "raw_records_fetched": len(records),
        "history_rows_added": history_rows_added,
        "arrival_date": today_date,
        "file_updated": MANDI_DATA_FILE,
        "history_file": MANDI_HISTORY_CSV,
    }
    _write_json_atomic(SYNC_LOG_FILE, sync_report)
    return sync_report


def run_daemon(interval_seconds: int = 3600):
    print(f"[Agmarknet Pipeline] Starting daemon (interval: {interval_seconds}s)...")
    while True:
        try:
            report = scrape_daily_mandi_bulletins()
            print(f"[Agmarknet Pipeline] Status: {report.get('status')}")
        except Exception as e:
            print(f"[Agmarknet Pipeline] Error: {e}")
        time.sleep(interval_seconds)


if __name__ == "__main__":
    if "--daemon" in sys.argv:
        interval = 3600
        if "--interval" in sys.argv:
            try:
                interval = int(sys.argv[sys.argv.index("--interval") + 1])
            except Exception:
                pass
        run_daemon(interval)
    else:
        print(json.dumps(scrape_daily_mandi_bulletins(), indent=2))
