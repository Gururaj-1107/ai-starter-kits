import json
import sys
import urllib.request
from urllib.error import HTTPError


def send(conflict=False, **data):
    body = json.dumps(data).encode()
    url = "http://127.0.0.1:"+ (sys.argv[1] if len(sys.argv)>1 else "8116") + "/api"
    try:
        req = urllib.request.Request(url,body,{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=10) as response:
            assert not conflict
            return json.load(response)
    except HTTPError as exc:
        if not conflict or exc.code!=409:
            raise


import uuid
data=dict(plate=uuid.uuid4().hex[:10].upper(),day="2027-03-05",mileage=8000,interval=9000)
def remaining(rows):
    return next(row["remaining"] for row in rows if row["plate"]==data["plate"])
assert remaining(send(**data))==1000
send(True, **data)
send(True, **dict(data,mileage=100,day="2027-03-06"))
assert remaining(send(complete=True, **data))==9000
send(True,complete=True,**data)
print("Fleet checks passed")
