import os
import sqlite3
from contextlib import closing
from flask import Flask, request, send_file, abort

app = Flask(__name__)
app.config.update(DATABASE="museum.db", MAX_CONTENT_LENGTH=65536)


@app.get("/")
@app.get("/visit")
def home():
    return send_file("index.html")


def contents(db):
    return dict(db.execute("SELECT name, body FROM trail"))


@app.route("/api", methods=["GET", "POST"])
def publish():
    with closing(sqlite3.connect(app.config["DATABASE"])) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS trail(name TEXT PRIMARY KEY, body TEXT)")
        if request.method == "POST":
            data = request.get_json()
            if not isinstance(data, dict) or not isinstance(data.get("text"), str):
                abort(400)
            lines = data["text"].strip().splitlines()
            if not 1 <= len(lines) <= 50:
                abort(400)
            for line in lines:
                if line.count("|") != 1 or any(not x.strip() or len(x)>500 for x in line.split("|")):
                    abort(400)
            for key in (["draft", "published"] if data.get("publish") is True else ["draft"]):
                db.execute("INSERT OR REPLACE INTO trail VALUES (?,?)", (key, "\n".join(lines)))
        return contents(db)


@app.get("/api/visit")
def visit():
    return {"published": publish().get("published", "")}


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT", "8070")))
