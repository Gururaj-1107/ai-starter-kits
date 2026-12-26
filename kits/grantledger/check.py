import json
import sys
import urllib.request
from urllib.error import HTTPError


def send(conflict=False, **data):
    body = json.dumps(data).encode()
    url = "http://127.0.0.1:"+ (sys.argv[1] if len(sys.argv)>1 else "8105") + "/api"
    try:
        req = urllib.request.Request(url,body,{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=10) as response:
            assert not conflict
            return json.load(response)
    except HTTPError as exc:
        if not conflict or exc.code!=409:
            raise


item=send(label="Sample",amount=900)["funds"][0]
send(grant=item["id"],label="Supplies",amount=400)
send(True,grant=item["id"],label="Rent",amount=501)
assert send(grant=item["id"],label="Rent",amount=500)["funds"][0]["balance"]==0
print("Grant checks passed")
