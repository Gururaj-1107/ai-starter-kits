import json
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from uuid import uuid4

url = "http://127.0.0.1:" + (sys.argv[1] if len(sys.argv)>1 else "8091") + "/api"


def post(entry):
    request = Request(url, json.dumps(entry).encode(), {"Content-Type": "application/json"})
    try:
        with urlopen(request, timeout=15) as response:
            return response.status
    except HTTPError as exc:
        return exc.code


key = uuid4().hex
entry = dict(id=key, debit="Cash", credit="Revenue", cents=100)
with ThreadPoolExecutor(4) as pool:
    assert list(pool.map(post, [entry]*4)) == [200]*4
    assert post(dict(entry, cents=123)) == 409
    assert post(dict(entry, id="bad", cents=-1)) == 400
    codes = pool.map(post, [dict(id=key+str(i), reversal=key) for i in range(2)])
    assert sorted(codes) == [200, 409]
with urlopen(url, timeout=10) as response:
    data = json.load(response)
    assert sum(b["net"] for b in data["balances"]) == 0
    assert sum(e["id"] == key for e in data["entries"]) == 1
    assert sum(e["reversal"] == key for e in data["entries"]) == 1
print("Journal concurrency and balance checks passed")
