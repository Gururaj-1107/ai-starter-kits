import csv
import math
import os
import sqlite3
from contextlib import closing
from flask import Flask, request, send_file

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 200000
DB = 'trail.db'


def analyze(track):
    points = []
    meters = climb = 0
    for row in csv.reader(track.splitlines(), strict=True):
        lat, lon, height = map(float,row)
        if not (-90 <= lat <= 90 and -180 <= lon <= 180 and -500 <= height <= 9000):
            raise ValueError()
        if points:
            a,b,h = points[-1]
            climb += max(0,height-h)
            r = math.radians
            d = math.sin(r(lat-a)/2)**2 + math.cos(r(a))*math.cos(r(lat))*math.sin(r(lon-b)/2)**2
            meters += 12742000*math.asin(math.sqrt(min(1,d)))
        points.append((lat,lon,height))
    if not 2 <= len(points) <= 2000:
        raise ValueError()
    return dict(points=points, meters=round(meters), climb=round(climb,1), csv=track)


@app.get('/')
def index():
    return send_file('index.html')


@app.route('/api', methods=['GET','POST'])
def route():
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute('create table if not exists trail(id integer primary key, track text)')
        if request.method == 'GET':
            row = db.execute('select track from trail where id=1').fetchone()
            return analyze(row[0]) if row else {}
        try:
            track = request.get_json()
            if not isinstance(track,str):
                raise ValueError()
            result = analyze(track)
        except (ValueError,csv.Error):
            return dict(error='Use 2–2000 valid latitude,longitude,elevation rows'), 422
        db.execute('insert or replace into trail values(1,?)',(track,))
        return result


if __name__ == '__main__':
    app.run(host='127.0.0.1',port=int(os.getenv('PORT',8064)))
