import json
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen

base = "http://127.0.0.1:" + sys.argv[1]


def post(path, expected=200):
    try:
        with urlopen(Request(base + path, method="POST"), timeout=5) as response:
            assert expected == response.status
            return response.read()
    except HTTPError as exc:
        assert exc.code == expected


post("/tickets?code=TEST&qty=0", 400)
for approve in ("false", "true"):
    ticket = json.loads(post("/tickets?code=TEST&qty=2"))
    action = "/tickets/" + ticket + "?approve=" + approve
    post(action)
    post(action, 409)
    with urlopen(base + "/desk", timeout=5) as response:
        data = json.load(response)
    row = next(t for t in data["tickets"] if t["id"] == ticket)
    assert row["refund"] == (1200 if approve == "true" else 0)
    assert len([e for e in data["events"] if e["ticket"] == ticket]) == 2
post("/tickets?code=TEST&qty=40", 409)
