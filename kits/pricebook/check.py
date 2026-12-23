import json
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError

url = "http://127.0.0.1:" + (sys.argv[1] if len(sys.argv)>1 else "8101") + "/api"
sku = uuid.uuid4().hex.upper()


def revise(cents):
    data = json.dumps(dict(sku=sku, effective="2026-05-01", cents=cents)).encode()
    try:
        with urlopen(Request(url, data, {"Content-Type":"application/json"}), timeout=10) as response:
            return response.status
    except HTTPError as error:
        return error.code


assert revise(-1) == revise(1.2) == 400
with ThreadPoolExecutor(2) as pool:
    assert sorted(pool.map(revise, [150, 300])) == [200, 409]
for day, count in [("2026-04-30", 0), ("2026-05-01", 1)]:
    with urlopen(f"{url}?sku={sku}&day={day}", timeout=10) as response:
        assert len(json.load(response)["history"]) == count
