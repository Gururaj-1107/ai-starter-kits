import os
from threading import Lock

import duckdb
from fastapi import FastAPI
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, conint

app = FastAPI()
lock = Lock()


class Trace(BaseModel):
    route: str = Field(pattern=r"^/[a-zA-Z0-9_/-]{1,64}$")
    durations: list[conint(ge=0, le=3600000, strict=True)] = Field(min_length=1, max_length=500)


def stats(item=None, path="traces.duckdb"):
    with lock, duckdb.connect(path) as db:
        db.execute("CREATE TABLE IF NOT EXISTS samples(route VARCHAR, ms INTEGER, stamp TIMESTAMP DEFAULT current_timestamp)")
        if item:
            db.execute("INSERT INTO samples(route,ms) SELECT ?, unnest(?)", [item.route, item.durations])
        routes = db.execute("SELECT route,count(*),quantile_disc(ms,0.95) AS p95, max(ms) FROM samples GROUP BY route ORDER BY p95 DESC,route LIMIT 100").fetchall()
        slow = db.execute("SELECT route,ms,stamp FROM samples ORDER BY ms DESC,stamp DESC LIMIT 10").fetchall()
        return dict(routes=routes, slow=slow)


@app.get("/")
def index():
    return FileResponse("index.html")


@app.get("/api")
def report():
    return stats()


@app.post("/api")
def save(item: Trace):
    return stats(item)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT",8077)))
