import os
import sqlite3
import time
from contextlib import closing
from flask import Flask,request,abort,send_file

app=Flask(__name__)
app.config.update(DB="quiz.db",MAX_CONTENT_LENGTH=20000)


@app.get("/")
def index():
    return send_file("index.html")


def attempt(db,body,now):
    active=db.execute("SELECT id,total,deadline FROM attempts WHERE score IS NULL").fetchone()
    if active and now>=active[2]:
        db.execute("UPDATE attempts SET score=0 WHERE id=?",(active[0],))
        active=None
    action=body.get("action")
    if action=="add":
        if not all(isinstance(body.get(k),str) and 0<len(body[k].strip())<=200 for k in ("question","answer")):
            abort(400)
        db.execute("INSERT INTO questions(question,answer) VALUES(?,?)",(body["question"].strip(),body["answer"].strip()))
    elif action=="start":
        size,seconds=body.get("size"),body.get("seconds")
        if active or type(size)!=int or type(seconds)!=int or not 1<=size<=25 or not 10<=seconds<=3600:
            abort(400)
        if size>db.execute("SELECT count(*) FROM questions").fetchone()[0]:
            abort(400)
        record=db.execute("INSERT INTO attempts(total,deadline) VALUES(?,?)",(size,now+seconds))
        active=(record.lastrowid,size,now+seconds)
    elif action=="submit":
        if not active or body.get("id")!=active[0]:
            return
        answers=body.get("answers")
        if not isinstance(answers,list) or len(answers)!=active[1] or not all(isinstance(v,str) for v in answers):
            abort(400)
        keys=db.execute("SELECT answer FROM questions ORDER BY id LIMIT ?",(active[1],))
        score=sum(v.strip().casefold()==k.casefold() for v,(k,) in zip(answers,keys))
        db.execute("UPDATE attempts SET score=? WHERE id=?",(score,active[0]))
        return
    elif action:
        abort(400)
    return active


@app.route("/api",methods=["GET","POST"])
def quiz():
    body=request.get_json() if request.method=="POST" else {}
    if not isinstance(body,dict):
        abort(400)
    with closing(sqlite3.connect(app.config["DB"])) as db,db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("CREATE TABLE IF NOT EXISTS questions(id INTEGER PRIMARY KEY,question TEXT,answer TEXT)")
        db.execute("CREATE TABLE IF NOT EXISTS attempts(id INTEGER PRIMARY KEY,total INT,deadline INT,score INT)")
        db.execute("INSERT OR IGNORE INTO questions VALUES(1,'2 + 2 = ?','4')")
        active=attempt(db,body,int(time.time()))
        return dict(active=active,questions=[r[0] for r in db.execute("SELECT question FROM questions ORDER BY id")],
                    history=db.execute("SELECT score,total FROM attempts WHERE score IS NOT NULL ORDER BY id DESC").fetchall())


if __name__=="__main__":
    app.run(host="127.0.0.1",port=int(os.getenv("PORT",8076)))
