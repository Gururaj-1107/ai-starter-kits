import os
import sqlite3
from contextlib import closing

from flask import Flask, request, abort, send_file

app = Flask(__name__)
app.config.update(DB="places.db",MAX_CONTENT_LENGTH=8192)
FEATURES = ("Ramp","Lift","Quiet area","Accessible toilet")


@app.get("/")
def index():
    return send_file("index.html")


@app.route("/api",methods=["GET","POST"])
def review():
    feature = request.args.get("feature","")
    with closing(sqlite3.connect(app.config["DB"])) as db, db:
        db.execute('''CREATE TABLE IF NOT EXISTS places(id INTEGER PRIMARY KEY,venue TEXT,
                     feature TEXT,note TEXT,reviewed INTEGER DEFAULT 0)''')
        if request.method=="POST":
            body=request.get_json()
            if not isinstance(body,dict):
                abort(400)
            if "review" in body:
                if type(body["review"]) is not int or not 0 < body["review"] < 2**63:
                    abort(400)
                if not db.execute("UPDATE places SET reviewed=1 WHERE id=?",(body["review"],)).rowcount:
                    abort(404)
            else:
                if body.get("feature") not in FEATURES or not all(
                    isinstance(body.get(k),str) and 0<len(body[k].strip())<=180 for k in ("venue","note")):
                    abort(400)
                db.execute("INSERT INTO places(venue,feature,note) VALUES(?,?,?)",
                           (body["venue"].strip(),body["feature"],body["note"].strip()))
        return db.execute("SELECT * FROM places WHERE ?='' OR feature=? ORDER BY id DESC",(feature,feature)).fetchall()


if __name__=="__main__":
    app.run(host="127.0.0.1",port=int(os.getenv("PORT",8074)))
