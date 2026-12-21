import csv
import io
import os
import re
import duckdb
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, Response
from plotly.offline import get_plotlyjs

app = FastAPI()
DB = "schedule.duckdb"


def parse(text, fields):
    if len(text) > 262144:
        raise ValueError
    reader = csv.DictReader(io.StringIO(text.strip()))
    if not set(fields).issubset(reader.fieldnames or []):
        raise ValueError
    records = [tuple((row[key] or "").strip() for key in fields) for row in reader]
    if not records or len(records) > 5000 or any(not all(row) for row in records):
        raise ValueError
    return records


def ingest(stops, trips, times, db=DB):
    stations = parse(stops, ["stop_id", "stop_name"])
    routes = parse(trips, ["trip_id", "route_id"])
    service = parse(times, ["trip_id", "stop_id", "departure_time"])
    if len(dict(stations)) != len(stations) or len(dict(routes)) != len(routes):
        raise ValueError
    station_ids, trip_ids = dict(stations), dict(routes)
    departures = []
    for trip, stop, clock in service:
        if (trip not in trip_ids or stop not in station_ids or
                not re.fullmatch(r"(?:[0-3]\d|4[0-7]):[0-5]\d:[0-5]\d", clock)):
            raise ValueError
        departures.append((trip, stop, int(clock[:2])))
    with duckdb.connect(db) as con:
        con.begin()
        for name, rows, columns in [
            ("stations", stations, "stop_id varchar, station varchar"),
            ("routes", routes, "trip_id varchar, route varchar"),
            ("service", departures, "trip_id varchar, stop_id varchar, hr integer")
        ]:
            con.execute(f"create or replace table {name} ({columns})")
            con.executemany(f"insert into {name} values ({','.join('?' * len(rows[0]))})", rows)
        con.commit()


def summary(db=DB):
    with duckdb.connect(db) as con:
        if not con.execute("show tables").fetchall():
            return []
        return con.execute("""
            select route, station, hr, count(*) from service
            join routes using(trip_id) join stations using(stop_id)
            group by route, station, hr, stop_id order by hr, route, station, stop_id
        """).fetchall()


@app.post("/schedule")
async def load(payload: dict[str, str]):
    try:
        ingest(payload["stops"], payload["trips"], payload["times"])
        return summary()
    except (ValueError, KeyError, csv.Error):
        raise HTTPException(422, "Check CSV references and times")


@app.get("/report")
async def report():
    return summary()


@app.get("/plot.js")
def plot():
    return Response(get_plotlyjs(), media_type="application/javascript")


@app.get("/")
def home():
    return FileResponse("index.html")


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", 8053)))
