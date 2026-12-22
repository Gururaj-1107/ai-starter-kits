import os
import re
import sqlite3
from flask import Flask, request, send_file, abort, jsonify

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 300000
DB = 'captions.db'


def millis(value):
    match = re.fullmatch(r'(?:(\d{2}):)?([0-5]\d):([0-5]\d)[.,](\d{3})', value)
    if not match:
        raise ValueError('Invalid timestamp')
    h, m, s, ms = map(int, match.groups('0'))
    return ((h*60+m)*60+s)*1000+ms


def parse(text):
    blocks = re.split(r'\n[ \t]*\n+', text.replace('\r', '').strip('\ufeff \n'))
    if blocks[0] == 'WEBVTT':
        blocks.pop(0)
    if not 1 <= len(blocks) <= 500:
        raise ValueError('Expected 1–500 cues')
    cues = []
    for block in blocks:
        lines = block.splitlines()
        if '-->' not in lines[0]:
            lines.pop(0)
        if len(lines) < 2:
            raise ValueError('Incomplete cue')
        start, end = map(millis, lines[0].split(' --> '))
        if start >= end or (cues and start < cues[-1][1]):
            raise ValueError('Check timing or overlap')
        cues.append((start, end, '\n'.join(lines[1:])))
    return cues


def export(cues, vtt):
    def stamp(ms):
        seconds, frac = divmod(ms, 1000)
        minutes, sec = divmod(seconds, 60)
        hour, minute = divmod(minutes, 60)
        return f'{hour:02}:{minute:02}:{sec:02}'+('.' if vtt else ',')+f'{frac:03}'
    blocks = ['WEBVTT'] if vtt else []
    for i, (start, end, text) in enumerate(cues, 1):
        blocks.append(f'{i}\n{stamp(start)} --> {stamp(end)}\n{text}')
    return '\n\n'.join(blocks)+'\n'


@app.get('/')
def home():
    return send_file('index.html')


@app.route('/cues', methods=['GET', 'POST'])
def captions():
    cues = None
    if request.method == 'POST':
        value = request.get_json()
        if not isinstance(value, dict) or not isinstance(value.get('text'), str):
            abort(400)
        try:
            cues = parse(value['text'])
        except ValueError as exc:
            return jsonify(error=str(exc)), 422
    db = sqlite3.connect(DB)
    try:
        with db:
            db.execute('CREATE TABLE IF NOT EXISTS cues (start INTEGER PRIMARY KEY, end INTEGER, body TEXT)')
            if cues is not None:
                db.execute('DELETE FROM cues')
                db.executemany('INSERT INTO cues VALUES (?,?,?)', cues)
            data = db.execute('SELECT * FROM cues ORDER BY start').fetchall()
    finally:
        db.close()
    return jsonify(count=len(data), srt=export(data, False), vtt=export(data, True))


if __name__ == '__main__':
    app.run(port=int(os.getenv("PORT", "8062")))
