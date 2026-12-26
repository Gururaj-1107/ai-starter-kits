import json
import sys
import urllib.request
from urllib.error import HTTPError


def send(action, ticket=None, value="", conflict=False):
    body = json.dumps(dict(action=action,id=ticket,value=value)).encode()
    url = "http://127.0.0.1:"+ (sys.argv[1] if len(sys.argv)>1 else "8103") + "/api"
    try:
        req = urllib.request.Request(url,body,{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=10) as response:
            assert not conflict
            return json.load(response)
    except HTTPError as exc:
        if not conflict or exc.code!=409:
            raise


order=send("open",value="Test device")
ticket=order["orders"][0]["id"]
send("use",ticket,conflict=True)
send("assign",ticket,"Lin")
send("assign",ticket,"Sam",True)
assert send("use",ticket)["stock"]==order["stock"]-1
result=send("close",ticket)
send("use",ticket,conflict=True)
assert len([r for r in result["history"] if r["ticket"]==ticket])==4
print("Repair workflow passed")
