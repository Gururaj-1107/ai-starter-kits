import csv
import io
import os
import re
from datetime import date
from decimal import Decimal

import duckdb
from flask import Flask, request, send_file

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 128 * 1024
DB = "spend.duckdb"


def money(text):
    if not re.fullmatch(r"[0-9]{1,8}(\.[0-9]{1,2})?", text) or Decimal(text) <= 0:
        raise ValueError
    return int(Decimal(text) * 100)


def report(db, month):
    rows = db.execute("""SELECT coalesce(category,'Other'), count(*), sum(cents)
        FROM expenses LEFT JOIN rules USING(merchant)
        WHERE strftime(day,'%Y-%m')=? GROUP BY 1 ORDER BY 1""", [month]).fetchall()
    limit = db.execute("SELECT cents FROM budgets WHERE month=?", [month]).fetchone()
    return dict(rows=rows, budget=limit[0] if limit else None, month=month)


@app.get("/")
def index():
    return send_file("index.html")


@app.route("/api", methods=["GET", "POST"])
def expenses():
    try:
        data = request.get_json() if request.method == "POST" else request.args
        month = data["month"]
        if not re.fullmatch(r"[0-9]{4}-(0[1-9]|1[0-2])", month):
            raise ValueError
        with duckdb.connect(DB) as db:
            db.execute("CREATE TABLE IF NOT EXISTS expenses(id VARCHAR PRIMARY KEY,day DATE,merchant VARCHAR,cents BIGINT)")
            db.execute("CREATE TABLE IF NOT EXISTS rules(merchant VARCHAR PRIMARY KEY,category VARCHAR)")
            db.execute("CREATE TABLE IF NOT EXISTS budgets(month VARCHAR PRIMARY KEY,cents BIGINT)")
            db.execute("BEGIN")
            if request.method == "POST":
                if data["action"] == "import":
                    reader = csv.reader(io.StringIO(data["csv"]), strict=True)
                    if next(reader, []) != ["id", "day", "merchant", "amount"]:
                        raise ValueError
                    rows = list(reader)
                    if not 1 <= len(rows) <= 500:
                        raise ValueError
                    for key, day, merchant, amount in rows:
                        merchant = merchant.strip()
                        if not key.strip() or not merchant or max(len(key), len(merchant)) > 80:
                            raise ValueError
                        item = (date.fromisoformat(day), merchant, money(amount))
                        prior = db.execute("SELECT day,merchant,cents FROM expenses WHERE id=?", [key.strip()]).fetchone()
                        if prior and prior != item:
                            raise ValueError
                        if not prior:
                            db.execute("INSERT INTO expenses VALUES (?,?,?,?)", [key.strip(), *item])
                elif data["action"] == "map":
                    rule = [data[k].strip() for k in ("merchant", "category")]
                    if not all(0 < len(v) <= 80 for v in rule):
                        raise ValueError
                    db.execute("INSERT OR REPLACE INTO rules VALUES (?,?)", rule)
                elif data["action"] == "budget":
                    db.execute("INSERT OR REPLACE INTO budgets VALUES (?,?)", [month, money(data["budget"])])
                else:
                    raise ValueError
            db.execute("COMMIT")
            return report(db, month)
    except (KeyError, ValueError, AttributeError, TypeError, csv.Error, duckdb.Error):
        return {"error": "Check dates, fields, amounts and duplicate IDs."}, 400


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", 8118)), threaded=False)
