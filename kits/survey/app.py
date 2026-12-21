import csv
import io
import os
from threading import RLock
import duckdb
import uvicorn
from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.responses import FileResponse

app = FastAPI()
DB = "responses.duckdb"
# The local server runs one process with concurrent FastAPI request threads.
database_lock = RLock()


def replace(raw, db=DB):
    if len(raw) > 1_000_000:
        raise ValueError()
    reader = csv.reader(io.StringIO(raw.decode("utf-8-sig")), strict=True)
    if next(reader, []) != ["group", "score"]:
        raise ValueError()
    rows = []
    for group, score in reader:
        if not 1 <= len(group.strip()) <= 48 or score not in ("1","2","3","4","5"):
            raise ValueError()
        rows.append((group.strip(), int(score)))
    if not rows or len(rows) > 10000:
        raise ValueError()
    with database_lock, duckdb.connect(db) as con:
        con.begin()
        con.execute("create or replace table responses(cohort varchar, rating integer)")
        con.executemany("insert into responses values (?,?)", rows)
        con.commit()


def summary(db=DB):
    with database_lock, duckdb.connect(db) as con:
        con.execute("create table if not exists responses(cohort varchar, rating integer)")
        return [{"group": g, "count": n, "mean": m, "distribution": d}
                for g,n,m,d in con.execute("select cohort,count(*),round(avg(rating),2),histogram(rating) from responses group by cohort order by cohort").fetchall()]


@app.get("/")
def home():
    return FileResponse("index.html")


@app.get("/report")
def report():
    return summary()


@app.post("/import")
def upload(file: UploadFile):
    try:
        raw = file.file.read(1_000_001)
        with database_lock:
            replace(raw)
            return summary()
    except (ValueError, csv.Error):
        raise HTTPException(422, "Expected group,score with ratings 1–5. Limit 1 MB and 10,000 responses.")


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", "8051")))
