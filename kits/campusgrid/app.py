import csv
import io
import os
import re
import sqlite3
from contextlib import closing

import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import Response, FileResponse
from ortools.sat.python import cp_model

DB = "timetable.db"
app = FastAPI()


def solve(text, db=DB):
    lines = list(csv.reader(io.StringIO(text.strip())))
    if not 1 <= len(lines) <= 100:
        raise ValueError
    model = cp_model.CpModel()
    resources, courses = {}, {}
    for course, teacher, room, size, capacity, choices, lock in lines:
        if (course in courses or int(size) < 1 or int(size) > int(capacity)
                or any(not re.fullmatch(r"[A-Za-z0-9][\w -]{0,39}", key)
                       for key in (course, teacher, room))):
            raise ValueError
        slots = sorted(set(map(int, choices.split())))
        if not slots or slots[0] < 1 or slots[-1] > 40:
            raise ValueError
        slot = model.new_int_var_from_domain(cp_model.Domain.from_values(slots), course)
        if lock:
            if int(lock) not in slots:
                raise ValueError
            model.add(slot == int(lock))
        courses[course] = (teacher, room, slot)
        resources.setdefault(("teacher", teacher), []).append(slot)
        resources.setdefault(("room", room), []).append(slot)
    for group in resources.values():
        model.add_all_different(group)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 2
    solver.parameters.num_workers = 1
    if solver.solve(model) not in (cp_model.FEASIBLE, cp_model.OPTIMAL):
        raise ValueError
    with closing(sqlite3.connect(db)) as con, con:
        con.execute("create table if not exists schedule(course primary key, teacher, room, slot)")
        con.execute("delete from schedule")
        con.executemany("insert into schedule values(?,?,?,?)",
                        [(c, t, r, solver.value(v)) for c, (t, r, v) in courses.items()])


def schedule(db=DB):
    with closing(sqlite3.connect(db)) as con:
        if not con.execute("select 1 from sqlite_master where name='schedule'").fetchone():
            return []
        return con.execute("select * from schedule order by slot, course").fetchall()


@app.post("/solve")
async def generate(data: dict[str, str]):
    try:
        solve(data["courses"])
    except (KeyError, ValueError, csv.Error):
        raise HTTPException(422, "Check format, conflicts and room capacity")
    return schedule()


@app.get("/schedule")
async def read():
    return schedule()


@app.get("/export")
def export():
    output = io.StringIO()
    csv.writer(output).writerows([("course", "teacher", "room", "slot"), *schedule()])
    return Response(output.getvalue(), media_type="text/csv")


@app.get("/")
def home():
    return FileResponse("index.html")


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("PORT", 8054)))
