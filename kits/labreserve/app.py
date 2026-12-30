import os
import sqlite3
from datetime import date
from contextlib import closing

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

app = FastAPI(docs_url=None, redoc_url=None)
DB = "labs.db"


class Slot(BaseModel):
    resource: str = Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")
    day: date
    start: int = Field(ge=0, le=23)
    end: int = Field(ge=1, le=24)
    maintenance: bool = False


@app.get("/")
def home():
    return FileResponse("index.html")


@app.get("/api")
def reservations():
    with closing(sqlite3.connect(DB)) as db:
        db.row_factory = sqlite3.Row
        db.execute("""CREATE TABLE IF NOT EXISTS slots(
            id INTEGER PRIMARY KEY, resource TEXT COLLATE NOCASE, day TEXT,
            start INTEGER, end INTEGER, maintenance INTEGER, cancelled INTEGER DEFAULT 0)""")
        return [dict(row) for row in db.execute("SELECT * FROM slots ORDER BY day,resource,start,id")]


@app.post("/api")
def reserve(slot: Slot):
    reservations()
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        day = slot.day.isoformat()
        if slot.start >= slot.end:
            raise HTTPException(422, "End must follow start")
        if db.execute("""SELECT 1 FROM slots WHERE cancelled=0 AND resource=? AND day=?
                         AND start<? AND end>?""", (slot.resource, day, slot.end, slot.start)).fetchone():
            raise HTTPException(409, "Time already reserved")
        db.execute("INSERT INTO slots(resource,day,start,end,maintenance) VALUES(?,?,?,?,?)",
                   (slot.resource, day, slot.start, slot.end, slot.maintenance))
    return reservations()


@app.delete("/api/{key}")
def cancel(key: int):
    reservations()
    with closing(sqlite3.connect(DB)) as db, db:
        if not db.execute("UPDATE slots SET cancelled=1 WHERE id=? AND cancelled=0", (key,)).rowcount:
            raise HTTPException(409, "Refresh the list")
    return reservations()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", 8117)))
