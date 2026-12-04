"""Daily NE wind capacity factor and 100 m wind for the wind project page.

Usage: python3 scripts/generate-wind.py <path to base_fc_eolico_ne_diario.parquet>
Writes src/data/wind.json with one value per day (Jan 2022 - Oct 2026).
"""
import json
import sys

import pandas as pd

d = pd.read_parquet(sys.argv[1]).sort_values("data")
dates = pd.to_datetime(d["data"])
assert (dates.diff().dropna() == pd.Timedelta(days=1)).all(), "days must be consecutive"
out = {
    "start": dates.iloc[0].strftime("%Y-%m-%d"),
    "fc": [round(v * 1000) for v in d["fc"]],          # per mille
    "wind": [round(v * 100) for v in d["vento_100m_ms"]],  # hundredths of m/s
    "monthly": [round(v, 3) for v in d.groupby("mes")["fc"].mean()],
}
json.dump(out, open("src/data/wind.json", "w"), separators=(",", ":"))
print(len(out["fc"]), "days from", out["start"])
