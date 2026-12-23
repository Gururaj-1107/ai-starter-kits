import json
import os
import sqlite3
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from flask import Flask, request, send_from_directory

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 8192


def instant(value, zone):
    wall = datetime.strptime(value, "%Y-%m-%dT%H:%M")
    choices = set()
    for fold in (0, 1):
        utc = wall.replace(tzinfo=zone, fold=fold).astimezone(timezone.utc)
        if utc.astimezone(zone).replace(tzinfo=None) == wall:
            choices.add(utc)
    if len(choices) != 1:
        raise ValueError("Ambiguous or missing local time")
    return choices.pop()


def overlap(data):
    if not isinstance(data, dict):
        raise ValueError
    windows = []
    for key in ("a", "b"):
        zone = ZoneInfo(data[key+"zone"])
        start = instant(data[key+"start"], zone)
        end = instant(data[key+"end"], zone)
        if end <= start:
            raise ValueError
        windows.append((start, end))
    start = max(w[0] for w in windows)
    end = min(w[1] for w in windows)
    duration = max(0, int((end-start).total_seconds()/60))
    return {"minutes": duration, "start": start.isoformat(), "end": end.isoformat(),
            "input": {key+part: data[key+part] for key in "ab" for part in ("zone", "start", "end")}}


@app.get("/")
def home():
    return send_from_directory(".", "index.html")


@app.route("/api", methods=["GET", "POST"])
def api():
    with sqlite3.connect("slots.db") as db:
        db.execute("CREATE TABLE IF NOT EXISTS slots(id INTEGER PRIMARY KEY, result TEXT)")
        if request.method == "GET":
            row = db.execute("SELECT result FROM slots WHERE id=1").fetchone()
            return json.loads(row[0]) if row else {}
        try:
            result = overlap(request.get_json())
        except (ValueError, TypeError, KeyError, OverflowError, ZoneInfoNotFoundError):
            return {"detail": "Use valid IANA zones and ordered times outside daylight saving gaps or repeated hours."}, 400
        db.execute("INSERT OR REPLACE INTO slots VALUES (1, ?)", (json.dumps(result),))
        return result


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT", "8066")))
