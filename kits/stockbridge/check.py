import json
import sys
import urllib.request
from urllib.error import HTTPError


def send(conflict=False, **data):
    body = json.dumps(data).encode()
    url = "http://127.0.0.1:"+ (sys.argv[1] if len(sys.argv)>1 else "8120") + "/api"
    try:
        req = urllib.request.Request(url,body,{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=10) as response:
            assert not conflict
            return json.load(response)
    except HTTPError as exc:
        if not conflict or exc.code!=409:
            raise


def request(units):
    return send(action="request", origin="West", destination="North", units=units)["transfers"][0]["id"]


key = request(12)
send(True, action="dispatch", id=key)
send(action="approve", id=key)
send(action="dispatch", id=key)
send(True, action="dispatch", id=key)
state = send(action="receive", id=key, units=5)
assert sum(row["units"] for row in state["stock"]) == 293
send(True, action="receive", id=key, units=8)
state = send(action="receive", id=key, units=7)
assert sum(row["units"] for row in state["stock"]) == 300
rejected = request(1)
send(action="reject", id=rejected)
send(True, action="approve", id=rejected)
large = request(300)
send(action="approve", id=large)
send(True, action="dispatch", id=large)
assert send(action="request", origin="West", destination="South", units=1)["transfers"][1]["state"] == "approved"
