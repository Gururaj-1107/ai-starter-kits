import os
import sqlite3
from contextlib import closing
from datetime import date
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

app = FastAPI()
DB = "shifts.db"


class Shift(BaseModel):
    worker: str = Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")
    day: date
    start: int = Field(strict=True, ge=0, le=23)
    end: int = Field(strict=True, ge=1, le=24)
    available: int = Field(strict=True, ge=0, le=23)
    until: int = Field(strict=True, ge=1, le=24)


def coverage(rows):
    days = {}
    for worker, day, start, end in rows:
        days.setdefault(day, set(range(9, 17))).difference_update(range(start, end))
    return {day: sorted(hours) for day, hours in days.items()}


@app.get("/")
def index():
    return FileResponse("index.html")


def schedule(shift: Shift = None):
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS shifts(worker TEXT COLLATE NOCASE, day TEXT, start INT, end INT)")
        if shift:
            s = shift
            if not s.available <= s.start < s.end <= s.until:
                raise HTTPException(400, "Outside availability")
            db.execute("BEGIN IMMEDIATE")
            if db.execute("SELECT 1 FROM shifts WHERE worker=? AND day=? AND start<? AND end>?",
                          (s.worker, str(s.day), s.end, s.start)).fetchone():
                raise HTTPException(409, "Overlap")
            db.execute("INSERT INTO shifts VALUES(?,?,?,?)", (s.worker, str(s.day), s.start, s.end))
        rows = db.execute("SELECT * FROM shifts ORDER BY day,start").fetchall()
        return {"rows": rows, "gaps": coverage(rows)}


@app.get("/api")
def view():
    return schedule()


@app.post("/api")
def assign(shift: Shift):
    return schedule(shift)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", 8113)))
