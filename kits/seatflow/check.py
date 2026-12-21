# Optional integration check against a disposable local instance
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import json
import sys

def call(method, path):
    try:
        with urlopen(Request("http://127.0.0.1:"+str(int(sys.argv[1]))+path, method=method),timeout=10) as r:
            return r.status, r.read()
    except HTTPError as e:
        return e.code, None

with ThreadPoolExecutor(2) as pool:
    results = sorted(pool.map(lambda _: call("POST","/seats/C8"), range(2)))
assert [r[0] for r in results] == [201,409]
ticket = "/tickets/"+json.loads(results[0][1])
assert call("PUT",ticket)[0]==204
assert call("POST","/seats/C8")[0]==409
assert call("DELETE",ticket)[0]==204
assert call("PUT",ticket)[0]==409
assert call("POST","/seats/Z9")[0]==400
