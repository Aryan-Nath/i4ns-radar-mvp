"""Export the numbers the dashboard uses to show how far to trust an update.

Usage: python scripts/export_model_error.py
Writes web/src/modelError.json:
  error  average absolute error on 2024 alert days, by variable and hours ahead,
         for the neural update, for the 08:00 forecast at the same hours, and for
         "hold" (assume the latest reading does not change)
  range  lowest and highest 2023 (training year) observation of each variable
Rerun it after retraining the model.
"""
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pandas as pd

from i4ns_radar_mvp.data import VARS
from i4ns_radar_mvp.model import AHEAD, Predictor
from i4ns_radar_mvp.pipeline import TEST_YEAR, TRAIN_YEAR, lead_errors, resources, run_day

OUT = Path(__file__).resolve().parent.parent / "web" / "src" / "modelError.json"


def main():
    hourly, clim = resources()
    predictor = Predictor()
    rows = []
    for date in pd.date_range(f"{TEST_YEAR}-01-01", f"{TEST_YEAR}-12-31"):
        res = run_day(date, predictor, hourly, clim)
        if res is not None:
            rows += lead_errors(res)
    table = pd.DataFrame(rows, columns=["lead", "var", "forecast", "nn", "persist"])
    means = table.groupby(["var", "lead"])[["nn", "forecast", "persist"]].mean()
    train = hourly[hourly.index.year == TRAIN_YEAR]
    data = {
        "testYear": TEST_YEAR,
        "trainYear": TRAIN_YEAR,
        "error": {v: {"update": [round(float(means.loc[(v, k), "nn"]), 2) for k in range(1, AHEAD + 1)],
                      "forecast": [round(float(means.loc[(v, k), "forecast"]), 2) for k in range(1, AHEAD + 1)],
                      "hold": [round(float(means.loc[(v, k), "persist"]), 2) for k in range(1, AHEAD + 1)]}
                  for v in VARS},
        "range": {v: [round(float(train[v].min()), 1), round(float(train[v].max()), 1)] for v in VARS},
    }
    OUT.write_text(json.dumps(data, indent=2) + "\n")
    print(f"Wrote {OUT.relative_to(OUT.parent.parent.parent)}")


if __name__ == "__main__":
    main()
