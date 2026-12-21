import os
import sqlite3
from contextlib import closing, contextmanager
from datetime import date, timedelta
from flask import Flask, abort, request, send_file

app = Flask(__name__)
app.config.update(DB="cards.db", MAX_CONTENT_LENGTH=8192)


@contextmanager
def database():
    with closing(sqlite3.connect(app.config["DB"])) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("""CREATE TABLE IF NOT EXISTS cards(
          id INTEGER PRIMARY KEY, front TEXT UNIQUE, back TEXT, due TEXT,
          gap INTEGER DEFAULT 0, attempts INTEGER DEFAULT 0, correct INTEGER DEFAULT 0)""")
        yield db


@app.get("/")
def home():
    return send_file("index.html")


@app.get("/cards")
def cards():
    with database() as db:
        totals = db.execute("SELECT count(*),sum(attempts),sum(correct) FROM cards").fetchone()
        due = db.execute("SELECT * FROM cards WHERE due<=? ORDER BY due,id LIMIT 1",
                         (date.today().isoformat(),)).fetchone()
    return {"cards": totals[0], "attempts": totals[1] or 0, "correct": totals[2] or 0,
            "next": dict(due) if due else None}


@app.post("/cards")
def add():
    data = request.get_json()
    if not isinstance(data, dict) or not all(isinstance(data.get(k), str) and
            1 <= len(data[k].strip()) <= 300 for k in ("front", "back")):
        abort(422)
    with database() as db:
        try:
            db.execute("INSERT INTO cards(front,back,due) VALUES(?,?,?)",
                       (data["front"].strip(), data["back"].strip(), date.today().isoformat()))
        except sqlite3.IntegrityError:
            abort(409)
    return cards()


@app.post("/review/<int:key>")
def review(key):
    data = request.get_json()
    if not isinstance(data, dict) or not isinstance(data.get("remembered"), bool):
        abort(422)
    hit = data["remembered"]
    today = date.today()
    with database() as db:
        card = db.execute("SELECT * FROM cards WHERE id=?", (key,)).fetchone()
        if not card or card["attempts"] != data.get("attempts") or card["due"] > today.isoformat():
            abort(409)
        gap = min(90, max(2, card["gap"] * 2)) if hit else 1
        result = db.execute("""UPDATE cards SET gap=?, due=?, attempts=attempts+1, correct=correct+?
            WHERE id=? AND attempts=?""",
            (gap, (today + timedelta(days=gap)).isoformat(), int(hit), key, card["attempts"]))
        if not result.rowcount:
            abort(409)
    return cards()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", 8056)))
