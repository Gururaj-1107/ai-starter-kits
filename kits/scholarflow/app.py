import os
import sqlite3
from datetime import date
from contextlib import closing
from flask import Flask, request, abort, send_file

app = Flask(__name__)
app.config.update(DB="scholar.db", MAX_CONTENT_LENGTH=20000)


@app.get("/")
def index():
    return send_file("index.html")


@app.route("/api", methods=["GET","POST"])
def matches():
    with closing(sqlite3.connect(app.config["DB"])) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS awards(name TEXT PRIMARY KEY,deadline TEXT,score INTEGER,minimum INTEGER,transcript INTEGER,essay INTEGER)")
        if request.method == "POST":
            b = request.get_json()
            if not isinstance(b,dict) or not isinstance(b.get("name"),str) or not 1 <= len(b["name"].strip()) <= 80:
                abort(400)
            if any(type(b.get(k)) is not int or not 0 <= b[k] <= 100 for k in ["score","minimum"]):
                abort(400)
            try:
                deadline = date.fromisoformat(b.get("deadline"))
            except (TypeError, ValueError):
                abort(400)
            db.execute("INSERT OR REPLACE INTO awards VALUES(?,?,?,?,?,?)", (b["name"].strip(),deadline.isoformat(),b["score"],b["minimum"],b.get("transcript") is True,b.get("essay") is True))
        return [dict(row, status="Closed" if row["deadline"] < date.today().isoformat() else "Eligible" if row["score"] >= row["minimum"] else "Below minimum")
                for row in rows(db)]


def rows(db):
    db.row_factory = sqlite3.Row
    return db.execute("SELECT * FROM awards ORDER BY deadline,name")


if __name__ == "__main__":
    app.run(host="127.0.0.1",port=int(os.getenv("PORT",8078)))
