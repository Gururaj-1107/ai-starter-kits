import csv
import math
from statistics import NormalDist
import json
import os
from threading import Lock

import duckdb
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

app = FastAPI()
lock = Lock()


def validate(data):
    groups = []
    z = NormalDist().inv_cdf(0.9875)
    for name in ("a", "b"):
        n, k = data[name], data[name + "Wins"]
        if not (type(n) is type(k) is int and 0 <= k <= n <= 10**9 and n):
            raise ValueError()
        rate = k / n
        center = (rate + z*z/(2*n)) / (1 + z*z/n)
        radius = z * math.sqrt(rate*(1-rate)/n + z*z/(4*n*n)) / (1 + z*z/n)
        groups.append(dict(visitors=n, conversions=k, rate=rate,
                           low=max(0, center-radius), high=min(1, center+radius)))
    a, b = groups
    return dict(groups=groups, difference=b["rate"]-a["rate"],
                low=b["low"]-a["high"], high=b["high"]-a["low"])


def store(report=None):
    with lock, duckdb.connect("variants.duckdb") as db:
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
        report = validate(data)
    except (KeyError, ValueError, csv.Error):
        raise HTTPException(400, "Use 1 to one billion visitors and zero to that many conversions.")
    return store(report)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", "8069")))
