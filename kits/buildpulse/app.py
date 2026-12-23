import os
import threading
import duckdb
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

app = FastAPI()
lock = threading.Lock()
DB = 'runs.duckdb'


class Result(BaseModel):
    run: str = Field(pattern=r'^[\w.-]{1,60}$')
    commit: str = Field(pattern=r'^[\w.-]{1,60}$')
    test: str = Field(pattern=r'^[\w.-]{1,100}$')
    passed: bool = Field(strict=True)
    ms: int = Field(strict=True, ge=0, le=86400000)


def report(db):
    rows = db.execute("""
        with ordered as (
          select rowid as seq, *, lag(ms) over(partition by test, revision order by rowid) as previous
          from results
        )
        select test, revision, count(*), min(ok) != max(ok),
               last(ms-previous order by seq)
        from ordered
        group by test, revision order by test, revision
    """).fetchall()
    return [dict(test=t, commit=c, runs=n, flaky=f, delta=d) for t,c,n,f,d in rows]


@app.get('/')
def index():
    return FileResponse('index.html')


@app.get('/api')
@app.post('/api')
def ingest(rows: list[Result] | None = None):
    if rows is not None and not 1 <= len(rows) <= 500:
        raise HTTPException(422, 'Use 1 to 500 results')
    with lock, duckdb.connect(DB) as db:
        db.execute('create table if not exists results(run varchar, test varchar, revision varchar, ok boolean, ms integer, primary key(run,test))')
        db.begin()
        try:
            for row in rows or []:
                prior = db.execute('select revision,ok,ms from results where run=? and test=?', [row.run,row.test]).fetchone()
                values = (row.commit,row.passed,row.ms)
                if prior and prior != values:
                    raise HTTPException(409, 'Run already recorded with different results')
                if not prior:
                    db.execute('insert into results values (?,?,?,?,?)', [row.run,row.test,*values])
            db.commit()
        except Exception:
            db.rollback()
            raise
        return report(db)


if __name__ == '__main__':
    uvicorn.run(app, host='127.0.0.1', port=int(os.getenv('PORT',8063)))
