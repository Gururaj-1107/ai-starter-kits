import os
import sqlite3
import re
from contextlib import closing
from flask import Flask, request, abort, send_file

app = Flask(__name__)
app.config.update(DB="seats.db", MAX_CONTENT_LENGTH=32000)


@app.get("/")
def index():
    return send_file("index.html")


def allocate(db, b):
    if not isinstance(b,dict) or any(not isinstance(b.get(k),str) for k in ["rooms","slot","ids"]):
        abort(400)
    rooms,ids={},[v.strip() for v in b["ids"].split(",")]
    slot=b["slot"].strip()
    for pair in b["rooms"].split(","):
        match=re.fullmatch(r"([A-Za-z0-9_-]{1,24}):([1-9][0-9]{0,2})",pair.strip())
        if not match or match[1] in rooms:
            abort(400)
        rooms[match[1]]=int(match[2])
    if not slot or len(slot)>50 or len(ids)>500 or len(set(ids))!=len(ids) or len(rooms)>50 or any(not re.fullmatch(r"[A-Za-z0-9_-]{1,32}",v) for v in ids):
        abort(400)
    seats=[(room,n) for room,count in rooms.items() for n in range(1,count+1)]
    if len(ids)>len(seats):
        abort(409)
    try:
        db.executemany("INSERT INTO seats VALUES(?,?,?,?)",[(slot,person,*place) for person,place in zip(ids,seats)])
    except sqlite3.IntegrityError:
        abort(409)


@app.route("/api",methods=["GET","POST"])
def seating():
    with closing(sqlite3.connect(app.config["DB"])) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS seats(slot TEXT,person TEXT,room TEXT,seat INTEGER,PRIMARY KEY(slot,person),UNIQUE(slot,room,seat))")
        if request.method=="POST":
            allocate(db,request.get_json())
        return db.execute("SELECT * FROM seats ORDER BY slot,room,seat").fetchall()


if __name__=="__main__":
    app.run(host="127.0.0.1",port=int(os.getenv("PORT",8081)))
