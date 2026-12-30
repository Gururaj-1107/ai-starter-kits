import os
import sqlite3
from contextlib import closing
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from typing import Literal

app = FastAPI()
DB = 'circle.db'


class Entry(BaseModel):
    kind: Literal['expense', 'payment']
    payer: str = Field(pattern=r'^[A-Za-z0-9_-]{1,30}$')
    other: str = Field(pattern=r'^[A-Za-z0-9_-]{1,30}$')
    cents: int = Field(strict=True, gt=0, le=100000000)
    share: int = Field(strict=True, ge=0, le=100000000)


def balances(data=None):
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('''CREATE TABLE IF NOT EXISTS entries(
            id INTEGER PRIMARY KEY, kind TEXT, payer TEXT, other TEXT, cents INTEGER,
            share INTEGER, created TEXT DEFAULT CURRENT_TIMESTAMP)''')
        if data:
            if data.other == data.payer or data.share > data.cents:
                raise HTTPException(400, 'Check names and shares')
            if data.kind == 'payment':
                owed = db.execute('''SELECT COALESCE(sum(CASE WHEN other=? THEN share ELSE -share END),0)
                    FROM entries WHERE (payer=? AND other=?) OR (other=? AND payer=?)''',
                    (data.payer, data.payer, data.other, data.payer, data.other)).fetchone()[0]
                if data.cents > owed:
                    raise HTTPException(409, 'Payment exceeds open debt')
            db.execute('INSERT INTO entries(kind,payer,other,cents,share) VALUES(?,?,?,?,?)',
                       (data.kind, data.payer, data.other, data.cents,
                        data.cents if data.kind == 'payment' else data.share))
        db.row_factory = sqlite3.Row
        entries = [dict(row) for row in db.execute('SELECT * FROM entries ORDER BY id DESC')]
        pairs = {}
        for row in entries:
            pair = tuple(sorted((row['payer'], row['other'])))
            pairs[pair] = pairs.get(pair, 0) + row['share'] * (1 if pair[0] == row['payer'] else -1)
        return {'history': entries, 'debts': [[a, b, abs(n)] if n < 0 else [b, a, n]
                                              for (a, b), n in pairs.items() if n]}


@app.get('/')
def home():
    return FileResponse('index.html')


@app.get('/api')
def show():
    return balances()


@app.post('/api')
def save(entry: Entry):
    return balances(entry)


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host='127.0.0.1', port=int(os.getenv('PORT', 8121)))
