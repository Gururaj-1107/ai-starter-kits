import json
import os
import re
import sqlite3
from collections import Counter
from flask import Flask, request, send_from_directory

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 150000


def unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError
    return result


def dictionary(raw):
    data = json.loads(raw, object_pairs_hook=unique)
    if not isinstance(data, dict) or len(data)>1000:
        raise ValueError
    for key, text in data.items():
        if not key.strip() or not isinstance(text, str):
            raise ValueError
        if re.search(r"[{}]", re.sub(r"\{[A-Za-z_]\w*\}", "", text)):
            raise ValueError
    return data


def compare(base, target):
    if not base:
        raise ValueError
    def slots(text):
        return Counter(re.findall(r"\{([A-Za-z_]\w*)\}", text))
    missing = sorted(k for k in base if not target.get(k, "").strip())
    broken = sorted(k for k in base.keys() & target.keys() if k not in missing and slots(base[k]) != slots(target[k]))
    return dict(missing=missing, broken=broken, extra=sorted(target.keys()-base.keys()))


@app.get("/")
def home():
    return send_from_directory(".", "index.html")


@app.route("/api", methods=["GET", "POST"])
def api():
    with sqlite3.connect("translations.db") as db:
        db.execute("CREATE TABLE IF NOT EXISTS drafts(locale TEXT PRIMARY KEY, data TEXT)")
        if request.method == "GET":
            row = db.execute("SELECT data FROM drafts WHERE locale=?", (request.args.get("locale", "es"),)).fetchone()
            return json.loads(row[0]) if row else {}
        try:
            body = request.get_json()
            locale = body["locale"]
            if not re.fullmatch(r"[a-z]{2,3}(-[A-Z]{2})?", locale):
                raise ValueError
            base = dictionary(body["base"])
            target = dictionary(body["target"])
            report = dict(locale=locale, base=base, target=target, **compare(base, target))
        except (KeyError, TypeError, ValueError, RecursionError):
            return {"detail": "Use a locale like es or pt-BR and flat JSON strings with unique keys and {name} placeholders."}, 400
        db.execute("INSERT OR REPLACE INTO drafts VALUES (?,?)", (locale, json.dumps(report)))
        return report


if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT", "8068")))
