import csv
import io
import os
from datetime import date
from threading import Lock

import duckdb
from fastapi import FastAPI
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field, model_validator

app = FastAPI()
lock = Lock()


class Day(BaseModel):
    day: date
    recycling: float = Field(ge=0, le=1000000)
    compost: float = Field(ge=0, le=1000000)
    landfill: float = Field(ge=0, le=1000000)

    @model_validator(mode="after")
    def check_total(self):
        if not self.recycling + self.compost + self.landfill:
            raise ValueError("Enter a positive total")
        return self


def diversion(entry=None, path="waste.duckdb"):
    with lock, duckdb.connect(path) as db:
        db.execute("CREATE TABLE IF NOT EXISTS weights(day DATE PRIMARY KEY,recycling DOUBLE,compost DOUBLE,landfill DOUBLE)")
        if entry:
            db.execute("INSERT OR REPLACE INTO weights VALUES(?,?,?,?)",
                       [entry.day, entry.recycling, entry.compost, entry.landfill])
        return db.execute('''SELECT *,round(100*(recycling+compost)/(recycling+compost+landfill),2)
                             FROM weights ORDER BY day DESC''').fetchall()


@app.get("/")
def index():
    return FileResponse("index.html")


@app.get("/api")
def history():
    return diversion()


@app.post("/api")
def save(entry: Day):
    return diversion(entry)


@app.get("/report.csv")
def export():
    out = io.StringIO()
    rows = csv.writer(out)
    rows.writerow(["date","recycling_kg","compost_kg","landfill_kg","diverted_percent"])
    rows.writerows(diversion())
    return Response(out.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition":"attachment; filename=waste.csv"})


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app,host="127.0.0.1",port=int(os.getenv("PORT",8073)))
