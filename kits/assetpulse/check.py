import json
import sys
import urllib.request
from urllib.error import HTTPError


def send(conflict=False, **data):
    body = json.dumps(data).encode()
    url = "http://127.0.0.1:"+ (sys.argv[1] if len(sys.argv)>1 else "8106") + "/api"
    try:
        req = urllib.request.Request(url,body,{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=10) as response:
            assert not conflict
            return json.load(response)
    except HTTPError as exc:
        if not conflict or exc.code!=409:
            raise


item=send(label="Printer",cost=100,months=3)["assets"][0]
assert item["schedule"]==[67,34,0]
send(asset=item["id"],label="Service")
assert send(asset=item["id"],retire=True)["assets"][0]["retired"]
send(True,asset=item["id"],label="Invalid")
print("Asset checks passed")
