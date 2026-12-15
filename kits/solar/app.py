"""Daily solar measurements for a single local operator."""
import csv
import io
import os
import re
from datetime import date
from pathlib import Path

import duckdb
from flask import Flask, abort, redirect, render_template, request

app = Flask(__name__)
CSV_LIMIT = 256_000
# Allow for multipart headers, then check the file itself separately.
app.config.update(TRUSTED_HOSTS=["localhost", "127.0.0.1"], MAX_CONTENT_LENGTH=CSV_LIMIT + 16_384, DATABASE=os.getenv("SOLAR_DB", "yield.duckdb"))
HEADER = ["day", "array", "actual_kwh", "expected_kwh"]


def parse(data):
    rows = {}
    try:
        source = csv.reader(io.StringIO(data.decode("utf-8-sig")), strict=True)
        if next(source, []) != HEADER:
            raise ValueError("Use the four columns in sample.csv, in the same order.")
        for number, fields in enumerate(source, 2):
            if len(fields) != 4 or number > 5001:
                raise ValueError("Use four values per row and at most 5,000 readings.")
            day, name, actual, expected = fields
            if not re.fullmatch(r"[A-Za-z][\w -]{0,31}", name, re.ASCII) or name != name.strip():
                raise ValueError(f"Row {number} needs an array name starting with a letter.")
            try:
                if date.fromisoformat(day).isoformat() != day:
                    raise ValueError
            except ValueError:
                raise ValueError(f"Row {number} needs a valid YYYY-MM-DD date.") from None
            if not all(re.fullmatch(r"\d{1,8}(\.\d{1,3})?", v, re.ASCII) for v in (actual, expected)) or float(expected) == 0:
                raise ValueError(f"Row {number} needs nonnegative kWh and a positive target, up to 3 decimals.")
            if (day, name) in rows:
                raise ValueError(f"Duplicate day and array on row {number}.")
            rows[day, name] = (day, name, actual, expected)
    except (csv.Error, UnicodeError):
        raise ValueError("Use a UTF-8 CSV file.") from None
    if not rows:
        raise ValueError("Add at least one reading.")
    return list(rows.values())


def connect():
    db = duckdb.connect(app.config["DATABASE"])
    db.execute("""CREATE TABLE IF NOT EXISTS readings(
        day DATE, panel VARCHAR, actual DECIMAL(11,3), expected DECIMAL(11,3),
        PRIMARY KEY(day, panel))""")
    return db


@app.before_request
def local_only():
    if request.method == "POST" and request.headers.get("Origin", request.host_url.rstrip("/")) != request.host_url.rstrip("/"):
        abort(403)


def dashboard(error=None):
    with connect() as db:
        panels = db.execute("""SELECT panel, count(*), sum(actual), sum(expected),
            round(100 * sum(actual) / sum(expected), 1) AS performance
            FROM readings GROUP BY panel ORDER BY performance, panel""").fetchall()
        days = db.execute("""SELECT day, panel, expected - actual AS deficit
            FROM readings WHERE actual < expected ORDER BY deficit DESC, day, panel LIMIT 5""").fetchall()
    return render_template("index.html", panels=panels, days=days, error=error)


@app.get("/")
def home():
    return dashboard()


@app.errorhandler(413)
def too_large(_error):
    return dashboard("Choose a CSV file of 256 KB or less."), 413


@app.post("/import")
def ingest():
    sample = request.form.get("sample") == "yes"
    if sample:
        data = Path(__file__).with_name("sample.csv").read_bytes()
    elif "file" in request.files:
        data = request.files["file"].read(CSV_LIMIT + 1)
        if len(data) > CSV_LIMIT:
            abort(413)
    else:
        return dashboard("Choose a CSV file to import."), 400
    try:
        rows = parse(data)
    except ValueError as exc:
        return dashboard(str(exc)), 400
    with connect() as db:
        db.begin()
        if sample:
            db.executemany("INSERT OR IGNORE INTO readings VALUES (?, ?, ?, ?)", rows)
        else:
            db.executemany("INSERT OR REPLACE INTO readings VALUES (?, ?, ?, ?)", rows)
        db.commit()
    return redirect("/", 303)


@app.get("/readings.csv")
def export():
    stream = io.StringIO()
    writer = csv.writer(stream)
    writer.writerow(HEADER)
    with connect() as db:
        writer.writerows(db.execute("SELECT * FROM readings ORDER BY day, panel").fetchall())
    return stream.getvalue(), {"Content-Type": "text/csv", "Content-Disposition": "attachment; filename=readings.csv"}


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "5050")), threaded=False)
