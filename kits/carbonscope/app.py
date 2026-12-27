import csv
import io
import os
from threading import Lock
from typing import Literal
from datetime import date

import duckdb
from fastapi import FastAPI, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

app = FastAPI()
lock = Lock()


class Reading(BaseModel):
    day: date
    resource: Literal["Electricity (kWh)", "Fuel (L)", "Water (m3)"]
    amount: float = Field(gt=0, le=10000000)
    factor: float = Field(ge=0, le=10000)


def emissions(item=None, path="carbon.duckdb"):
    with lock, duckdb.connect(path) as db:
        db.execute("CREATE TABLE IF NOT EXISTS readings(day DATE, resource VARCHAR, amount DOUBLE, factor DOUBLE)")
        if item:
            db.execute("INSERT INTO readings VALUES(?,?,?,?)", [item.day,item.resource,item.amount,item.factor])
        months = db.execute("SELECT strftime(day,'%Y-%m'),sum(amount*factor) FROM readings GROUP BY 1 ORDER BY 1 DESC").fetchall()
        rows = db.execute("SELECT day, resource, amount, factor, amount*factor FROM readings ORDER BY day DESC").fetchall()
        return dict(months=months, rows=rows)


@app.get("/")
def index():
    return FileResponse("index.html")


@app.get("/api")
def report():
    return emissions()


@app.post("/api")
def save(item: Reading):
    return emissions(item)


@app.get("/report.csv")
def export():
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Date","Resource","Units","Factor","kg CO2e"])
    writer.writerows(emissions()["rows"])
    return Response(buf.getvalue(),media_type="text/csv",headers={"Content-Disposition":"attachment; filename=readings.csv"})


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT",8079)))
