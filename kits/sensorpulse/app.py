import csv
import math
import io
import json
import os
from threading import Lock

import duckdb
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

app = FastAPI()
lock = Lock()


def analyze(data):
    period, lo, hi = data["period"], data["low"], data["high"]
    if type(period) is not int or not 1 <= period <= 86400:
        raise ValueError()
    if not all(type(x) in (float, int) and math.isfinite(x) for x in (lo, hi)) or lo > hi:
        raise ValueError()
    text = data["csv"]
    if not isinstance(text, str) or len(text)>100000:
        raise ValueError()
    rows = csv.reader(io.StringIO(text.strip()), strict=True)
    if next(rows, None) != ["second", "value"]:
        raise ValueError()
    last = None
    missing = outside = count = 0
    for second, value in rows:
        t, v = int(second), float(value)
        if not 0 <= t <= 10**12 or t % period or not math.isfinite(v):
            raise ValueError()
        if last is not None:
            if t <= last:
                raise ValueError()
            missing += (t-last)//period - 1
        outside += not lo <= v <= hi
        count += 1
        last = t
    if not count:
        raise ValueError()
    return dict(missing=missing, outside=outside, count=count, period=period, low=lo, high=hi)


def store(report=None):
    with lock, duckdb.connect("pulse.duckdb") as db:
        db.execute("CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, summary VARCHAR)")
        if report:
            db.execute("INSERT OR REPLACE INTO reports VALUES (1, ?)", [json.dumps(report)])
        row = db.execute("SELECT summary FROM reports WHERE id=1").fetchone()
        return json.loads(row[0]) if row else {}


@app.get("/")
def home():
    return FileResponse("index.html")


@app.get("/api")
def latest():
    return store()


@app.post("/api")
def run(data: dict):
    try:
        report = analyze(data)
    except (KeyError, ValueError, csv.Error, OverflowError):
        raise HTTPException(400, "Check column names, thresholds and ascending intervals.")
    return store(report)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", "8071")))
