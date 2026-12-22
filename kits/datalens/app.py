import os
from threading import Lock
import csv
import io
import json
from pathlib import Path

import duckdb
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

app = FastAPI()
DB = 'profiles.duckdb'
# The local server has one process and multiple FastAPI request threads.
profile_lock = Lock()


class Upload(BaseModel):
    csv: str = Field(max_length=100000)


def profile(text):
    reader = csv.reader(io.StringIO(text.lstrip('\ufeff')), strict=True)
    names = [s.strip() for s in next(reader, [])]
    if not names or not all(names) or len(names) > 40 or len(set(names)) != len(names):
        raise ValueError('Use 1–40 distinct headers')
    seen, duplicates = set(), 0
    missing = dict.fromkeys(names, 0)
    for i, row in enumerate(reader, 1):
        if i > 2000 or len(row) != len(names):
            raise ValueError('Check column counts and the 2000 row limit')
        values = tuple(s.strip() for s in row)
        duplicates += int(values in seen)
        seen.add(values)
        for key, value in zip(names, values):
            missing[key] += int(not value)
    if not seen:
        raise ValueError('Supply at least one row')
    return dict(rows=len(seen)+duplicates, duplicates=duplicates, missing=missing)


def history(text=None, db=None):
    report = profile(text) if text is not None else None
    with profile_lock, duckdb.connect(db or DB) as conn:
        conn.execute("CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY, body VARCHAR)")
        conn.begin()
        previous = conn.execute("SELECT body FROM reports WHERE id=1").fetchone()
        last = json.loads(previous[0]) if previous else {}
        if not report:
            return last
        before, after = set(last.get('missing', {})), set(report['missing'])
        report.update(added=sorted(after-before), removed=sorted(before-after))
        conn.execute("INSERT OR REPLACE INTO reports VALUES (1, ?)", [json.dumps(report)])
        conn.commit()
        return report


@app.get('/')
def home():
    return FileResponse(Path(__file__).with_name('index.html'))


@app.get('/profile')
def current():
    return history()


@app.post('/profile')
def analyze(upload: Upload):
    try:
        return history(upload.csv)
    except (ValueError, csv.Error) as error:
        raise HTTPException(422, str(error)) from error


if __name__ == '__main__':
    uvicorn.run(app, host='127.0.0.1', port=int(os.getenv("PORT", "8061")))
