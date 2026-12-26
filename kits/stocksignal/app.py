from math import ceil
import os
from threading import Lock

import duckdb
from fastapi import FastAPI
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, conint

app=FastAPI()
lock=Lock()
Count=conint(ge=0,le=1000000)


class Stock(BaseModel):
    sku: str = Field(pattern=r"^[A-Za-z0-9_-]{1,48}$")
    units: Count
    lead: int = Field(ge=1,le=365)
    buffer: Count
    sales: list[Count] = Field(min_length=1,max_length=365)


def reorder(item):
    window=item.sales[-7:]
    target=ceil(sum(window)*item.lead/len(window))+item.buffer
    trend=sum(item.sales[-3:])-sum(item.sales[-6:-3]) if len(window)>=6 else None
    return target,max(0,target-item.units),trend


def store(item=None,path="stock.duckdb"):
    with lock,duckdb.connect(path) as db:
        db.execute("CREATE TABLE IF NOT EXISTS stock(sku TEXT PRIMARY KEY, units INT, lead_days INT, buffer INT, sales INT[])")
        if item:
            db.execute("INSERT OR REPLACE INTO stock VALUES(?,?,?,?,?)",
                       [item.sku,item.units,item.lead,item.buffer,item.sales])
        result=[]
        for sku,units,lead,buffer,sales in db.execute("SELECT * FROM stock ORDER BY sku").fetchall():
            target,qty,trend=reorder(Stock(sku=sku,units=units,lead=lead,buffer=buffer,sales=sales))
            result.append(dict(sku=sku,units=units,target=target,qty=qty,trend=trend,sales=sales))
        return result


@app.get("/")
def index():
    return FileResponse("index.html")


@app.get("/api")
def history():
    return store()


@app.post("/api")
def save(item: Stock):
    return store(item)


if __name__=="__main__":
    import uvicorn
    uvicorn.run(app,host="127.0.0.1",port=int(os.getenv("PORT",8075)))
