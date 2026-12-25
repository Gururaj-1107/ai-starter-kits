import os
import re
import sqlite3
from contextlib import closing
from flask import Flask, request, send_file, abort, Response

app = Flask(__name__)
app.config.update(DATABASE="references.db", MAX_CONTENT_LENGTH=8192)


@app.get("/")
def home():
    return send_file("index.html")


def database():
    db = sqlite3.connect(app.config["DATABASE"])
    db.row_factory = sqlite3.Row
    db.execute("CREATE TABLE IF NOT EXISTS papers(id INTEGER PRIMARY KEY, doi TEXT UNIQUE, title TEXT, author TEXT, year INTEGER, shelf TEXT)")
    return db


@app.post("/api")
def add_paper_by_doi():
    data = request.get_json()
    keys = ("doi", "title", "author", "year", "shelf")
    if not isinstance(data, dict) or not all(isinstance(data.get(k), str) for k in keys):
        abort(400)
    doi, title, author, year, shelf = (data[k].strip() for k in keys)
    doi = doi.lower().removeprefix("https://doi.org/")
    if not re.fullmatch(r"10\.[0-9]{4,9}/[-a-z0-9./:();]{1,150}", doi) or not re.fullmatch("[1-9][0-9]{3}", year):
        abort(400)
    if not all(re.fullmatch(r"[^{}\\\x00-\x1f]{1,180}", x) for x in (title, author, shelf)):
        abort(400)
    try:
        with closing(database()) as db, db:
            db.execute("INSERT INTO papers(doi,title,author,year,shelf) VALUES(?,?,?,?,?)", (doi,title,author,year,shelf))
    except sqlite3.IntegrityError:
        abort(409)
    return {"saved": True}, 201


@app.get("/api")
@app.get("/collection.bib")
def library():
    with closing(database()) as db:
        rows = [dict(r) for r in db.execute("SELECT * FROM papers WHERE shelf=? ORDER BY id", (request.args.get("shelf", ""),))]
        shelves = [r[0] for r in db.execute("SELECT DISTINCT shelf FROM papers ORDER BY shelf")]
    if request.path == "/api":
        return dict(papers=rows, shelves=shelves)
    entries = []
    for row in rows:
        fields = [key+" = {"+re.sub(r"([%_&#$])", r"\\\1", str(row[key]))+"}" for key in ("title","author","year","doi")]
        entries.append("@misc{paper"+str(row["id"])+",\n  "+",\n  ".join(fields)+"\n}")
    return Response("\n\n".join(entries), mimetype="text/plain", headers={"Content-Disposition":"attachment; filename=collection.bib"})


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT", "8072")))
