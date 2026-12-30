import csv
import io
import os
from datetime import date
import duckdb
from flask import Flask, request, send_file

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 200000
DB = 'grid.duckdb'


def report(db, flat, peak, off):
    hours = db.execute('SELECT day,peak,offpeak FROM readings ORDER BY day DESC').fetchall()
    return dict(history=[[d.isoformat(), p, o] for d, p, o in hours],
                flat=sum((p+o)*flat for _, p, o in hours),
                timed=sum(p*peak+o*off for _, p, o in hours))


@app.get('/')
def home():
    return send_file('index.html')


@app.route('/api', methods=['GET', 'POST'])
def usage():
    try:
        with duckdb.connect(DB) as db:
            db.execute('CREATE TABLE IF NOT EXISTS readings(day DATE PRIMARY KEY, peak INTEGER, offpeak INTEGER)')
            db.execute('CREATE TABLE IF NOT EXISTS prices(id INTEGER PRIMARY KEY, flat INTEGER, peak INTEGER, offpeak INTEGER)')
            if request.method == 'POST':
                data = request.get_json()
                rates = [data[k] for k in ('flat', 'peak', 'off')]
                if any(type(r) is not int or not 0 <= r <= 10000 for r in rates):
                    raise ValueError
                rows = {}
                for day, p, o in csv.reader(io.StringIO(data['csv']), strict=True):
                    key = date.fromisoformat(day)
                    if key in rows or not all(0 <= int(v) <= 1000000 for v in (p,o)):
                        raise ValueError
                    rows[key] = (int(p), int(o))
                db.execute('BEGIN')
                for day, (p, o) in rows.items():
                    db.execute('INSERT OR REPLACE INTO readings VALUES (?,?,?)', [day,p,o])
                db.execute('INSERT OR REPLACE INTO prices VALUES (1,?,?,?)', rates)
                db.execute('COMMIT')
            rates = db.execute('SELECT flat,peak,offpeak FROM prices').fetchone() or (20,30,10)
            return dict(report(db,*rates), rates=rates)
    except (ValueError, KeyError, TypeError, csv.Error, duckdb.Error):
        return {'error':'Check rates and CSV dates, duplicates and whole kWh.'}, 400


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=int(os.getenv('PORT', 8122)), threaded=False)
