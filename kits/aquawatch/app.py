import csv
import io
import os
import re
from datetime import date
from decimal import Decimal, InvalidOperation

import duckdb
import uvicorn
from fastapi import FastAPI, HTTPException, Response
from fastapi.responses import FileResponse
from plotly.offline import get_plotlyjs

app = FastAPI()
DB = "water.duckdb"


def ingest(text, db=DB):
    if len(text) > 262144:
        raise ValueError
    data = {}
    for row in csv.DictReader(io.StringIO(text.strip())):
        key = row["meter"], date.fromisoformat(row["day"])
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,32}", key[0]) or key in data:
            raise ValueError
        if not re.fullmatch(r"\d{1,9}(\.\d{1,2})?", row["litres"]):
            raise ValueError
        data[key] = Decimal(row["litres"])
    if not 1 <= len(data) <= 5000:
        raise ValueError
    with duckdb.connect(db) as con:
        con.begin()
        con.execute("""CREATE TABLE IF NOT EXISTS readings(
          meter VARCHAR, day DATE, litres DECIMAL(12,2), PRIMARY KEY(meter,day))""")
        con.executemany("INSERT OR REPLACE INTO readings VALUES(?,?,?)",
                        [(m, d, n) for (m, d), n in data.items()])
        con.commit()


def report(db=DB):
    with duckdb.connect(db) as con:
        if not con.execute("SHOW TABLES").fetchall():
            return []
        rows = con.execute("""
          SELECT meter, day, litres, avg(litres) OVER w, count(*) OVER w
          FROM readings WINDOW w AS (PARTITION BY meter ORDER BY day
            ROWS BETWEEN 7 PRECEDING AND 1 PRECEDING)
          ORDER BY meter, day
        """).fetchall()
    return [{"meter": m, "day": d.isoformat(), "litres": float(n),
             "flag": count >= 3 and float(n) > mean * 1.5}
            for m, d, n, mean, count in rows]


@app.get("/")
def home():
    return FileResponse("index.html")


@app.get("/plot.js")
def plot():
    return Response(get_plotlyjs(), media_type="application/javascript")


@app.post("/readings")
async def load(payload: dict[str, str]):
    try:
        ingest(payload["data"])
    except (TypeError, KeyError, ValueError, InvalidOperation, csv.Error):
        raise HTTPException(422, "Expected meter,day,litres")
    return report()


@app.get("/report")
async def results():
    return report()


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", 8055)))
