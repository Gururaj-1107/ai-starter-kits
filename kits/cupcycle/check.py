import json
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError

url = "http://127.0.0.1:" + (sys.argv[1] if len(sys.argv)>1 else "8102") + "/api"
sku = uuid.uuid4().hex.upper()


def move(action):
    data = json.dumps(dict(tag=sku, action=action)).encode()
    try:
        with urlopen(Request(url, data, {"Content-Type":"application/json"}), timeout=10) as response:
            return response.status
    except HTTPError as error:
        return error.code


assert move("other") == 400
assert move("return") == 409
for action in ("checkout", "return"):
    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(move, [action, action])) == [200, 409]
with urlopen(f"{url}?tag={sku}", timeout=10) as response:
    record = json.load(response)
    assert record["balance"] == 0
    assert [row["delta"] for row in record["history"]] == [-200, 200]
