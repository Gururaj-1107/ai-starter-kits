import csv
import io
import os
import re
from datetime import date
from threading import Lock

import duckdb
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

app = FastAPI()
lock = Lock()


def parse(text):
    if not isinstance(text, str) or len(text) > 250000:
        raise ValueError
    rows = csv.reader(io.StringIO(text), strict=True)
    if next(rows, []) != ["member", "date", "segment"]:
        raise ValueError
    events, segments = set(), {}
    for member, day, segment in rows:
        if any(not re.fullmatch(r"[A-Za-z0-9_-]{1,32}", s) for s in (member, segment)):
            raise ValueError
        if segments.setdefault(member, segment) != segment or len(set(segments.values())) > 30:
            raise ValueError
        stamp = date.fromisoformat(day)
        if stamp.isoformat() != day or not 2000 <= stamp.year <= 2100:
            raise ValueError
        events.add((member, stamp.replace(day=1), segment))
    if not events:
        raise ValueError
    return sorted(events)


def report(db, segment=""):
    rows = db.execute("""
        WITH activity AS (
          SELECT member, month, min(month) OVER (PARTITION BY member) AS cohort
          FROM events WHERE ? = '' OR segment = ?
        )
        SELECT cohort, date_diff('month',cohort,month), count(DISTINCT member)
        FROM activity GROUP BY 1,2 ORDER BY 1,2
    """, [segment, segment]).fetchall()
    last = db.execute("SELECT max(month) FROM events").fetchone()[0]
    cohorts = {}
    for month, offset, count in rows:
        cohorts.setdefault(month, {})[offset] = count
    table = []
    for month, counts in cohorts.items():
        months = (last.year-month.year)*12 + last.month-month.month
        table.append([month.isoformat()[:7], counts[0]] + [
            round(100*counts.get(i, 0)/counts[0], 1) for i in range(min(12, months)+1)])
    return {"table": table, "segments": [s[0] for s in db.execute(
        "SELECT DISTINCT segment FROM events ORDER BY 1").fetchall()]}


@app.get("/")
def home():
    return FileResponse("index.html")


@app.get("/api")
def load(segment: str = ""):
    return snapshot(None, segment)


@app.post("/api")
def save(data: dict):
    try:
        return snapshot(parse(data.get("csv")), "")
    except (ValueError, csv.Error):
        raise HTTPException(400, "Check member, date (YYYY-MM-DD) and one segment per member.")


def snapshot(events, segment):
    with lock, duckdb.connect("events.duckdb") as db:
        db.execute("CREATE TABLE IF NOT EXISTS events(member VARCHAR, month DATE, segment VARCHAR)")
        if events:
            db.begin()
            db.execute("DELETE FROM events")
            db.executemany("INSERT INTO events VALUES (?, ?, ?)", events)
            db.commit()
        return report(db, segment)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", "8065")))
