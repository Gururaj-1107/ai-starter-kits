import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from uuid import uuid4

url = "http://127.0.0.1:" + (sys.argv[1] if len(sys.argv)>1 else "8092") + "/api"
workspace = uuid4().hex


def post(**changes):
    data = dict(id="hold", action="reserve", workspace=workspace, amount=60, seconds=120)
    data.update(changes)
    req = Request(url, json.dumps(data).encode(), {"Content-Type":"application/json"})
    try:
        with urlopen(req, timeout=10) as response:
            return response.status
    except HTTPError as error:
        return error.code


def usage():
    with urlopen(url+"?workspace="+workspace, timeout=10) as response:
        return json.load(response)


with ThreadPoolExecutor(4) as pool:
    codes = list(pool.map(lambda i: post(id=str(i)), range(4)))
assert sorted(codes) == [200,409,409,409]
key = str(codes.index(200))
assert post(id=key) == 200
assert post(id=key, amount=20) == 409
assert post(id=key, action="commit") == post(id=key, action="commit") == 200
assert usage()["consumed"] == 60
assert post(amount=0) == 400
assert post(amount=40, seconds=1) == 200
assert usage()["available"] == 0
time.sleep(1.2)
assert post(action="commit") == 409
assert usage()["available"] == 40
assert post(workspace=uuid4().hex, amount=100) == 200
print("Concurrent allocation, isolation, expiry and idempotency passed")
