import csv
import io
import json
import os
import re
from datetime import date
from threading import Lock

import duckdb
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse

app = FastAPI()
lock = Lock()


def valid(kind, cell):
    if kind == "integer":
        return bool(re.fullmatch(r"-?[0-9]+", cell))
    if kind == "date":
        try:
            return date.fromisoformat(cell).isoformat() == cell
        except ValueError:
            return False
    return True


def validate(data):
    contract, key, source = data["contract"], data["key"], data["csv"]
    if not all(isinstance(x, str) for x in (contract, key, source)) or len(source)>250000 or len(contract)>2000:
        raise ValueError
    fields = {}
    for item in contract.split(","):
        name, kind = map(str.strip, item.split(":"))
        if name in fields or not re.fullmatch(r"[a-zA-Z_]\w{0,39}", name) or kind not in ("date", "integer", "text"):
            raise ValueError
        fields[name] = kind
    if key not in fields:
        raise ValueError
    rows = csv.reader(io.StringIO(source), strict=True)
    header = next(rows, [])
    if not header or any(not re.fullmatch(r"[a-zA-Z_]\w{0,39}", h) for h in header) or len(header) != len(set(header)):
        raise ValueError
    seen, missing, invalid = set(), {}, {}
    count = duplicates = 0
    for row in rows:
        if len(row) != len(header):
            raise ValueError
        count += 1
        record = dict(zip(header, map(str.strip, row)))
        value = record.get(key)
        if value:
            duplicates += value in seen
            seen.add(value)
        for field, kind in fields.items():
            if field not in record:
                continue
            if not record[field]:
                missing[field] = missing.get(field, 0)+1
            elif not valid(kind, record[field]):
                invalid[field] = invalid.get(field, 0)+1
    if not count:
        raise ValueError
    return dict(rows=count, duplicates=duplicates, missing=missing, invalid=invalid,
                missing_columns=sorted(fields.keys()-set(header)), extra_columns=sorted(set(header)-fields.keys()))


def store(report=None):
    with lock, duckdb.connect("quality.duckdb") as db:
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
        raise HTTPException(400, "Check the column contract, unique key, header names and row widths.")
    return store(report)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", "8067")))
