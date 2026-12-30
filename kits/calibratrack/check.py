import json
import sys
import urllib.request
from urllib.error import HTTPError


def send(conflict=False, **data):
    body = json.dumps(data).encode()
    url = "http://127.0.0.1:"+ (sys.argv[1] if len(sys.argv)>1 else "8124") + "/api"
    try:
        req = urllib.request.Request(url,body,{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=10) as response:
            assert not conflict
            return json.load(response)
    except HTTPError as exc:
        if not conflict or exc.code!=409:
            raise



import uuid
unit = 'test-'+uuid.uuid4().hex[:8]
data = dict(unit=unit, day="2024-01-01", interval=30, result="pass")
assert send(**data)["history"][0]["unit"] == unit
send(conflict=True, **data)
send(**dict(data, day="2024-02-01", result="fail"))
