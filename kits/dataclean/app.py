import csv
import io
import os
import duckdb
from contextlib import closing
from flask import Flask, request, abort, send_file, Response

app = Flask(__name__)
app.config.update(DB="clean.duckdb", MAX_CONTENT_LENGTH=128000)


def clean_csv(raw):
    if not isinstance(raw, str) or len(raw)>100000 or chr(0) in raw:
        abort(400)
    rows = csv.reader(io.StringIO(raw), strict=True)
    header = [v.strip() for v in next(rows, [])]
    if not 1 <= len(header) <= 50 or not all(header) or len(set(header)) != len(header):
        abort(400)
    output = io.StringIO()
    writer = csv.writer(output)
    seen = set()
    duplicates = missing = 0
    def emit(row):
        writer.writerow(["'"+v if v.startswith(("=", "+", "-", "@")) else v for v in row])
    emit(header)
    for row in rows:
        values = tuple(v.strip() for v in row)
        if len(values)!=len(header) or not all(values):
            missing += 1
        elif values in seen:
            duplicates += 1
        else:
            emit(values)
            seen.add(values)
    return len(seen), duplicates, missing, output.getvalue()


@app.get("/")
def index():
    return send_file("index.html")


@app.route("/api", methods=["GET","POST"])
@app.get("/clean.csv")
def report():
    with closing(duckdb.connect(app.config["DB"])) as db:
        db.execute("CREATE TABLE IF NOT EXISTS report(kept INT, duplicates INT, missing INT, content TEXT)")
        if request.method == "POST":
            body = request.get_json()
            if not isinstance(body, dict):
                abort(400)
            try:
                result = clean_csv(body.get("csv"))
            except csv.Error:
                abort(400)
            db.execute("BEGIN")
            db.execute("DELETE FROM report")
            db.execute("INSERT INTO report VALUES(?,?,?,?)", result)
            db.execute("COMMIT")
        row = db.execute("SELECT * FROM report").fetchone()
        if request.path.endswith(".csv"):
            if not row:
                abort(404)
            return Response(row[3], mimetype="text/csv",headers={"Content-Disposition":"attachment; filename=clean.csv"})
        return [row[:3]] if row else []


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.getenv("PORT",8114)))
