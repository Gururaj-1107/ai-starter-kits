import json
import sys
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4

code = "TEST-" + uuid4().hex[:8]


def post(action="", expected=200, **fields):
    req = Request("http://127.0.0.1:" + sys.argv[1] + "/lots" + action,
                  data=json.dumps(dict(code=code, **fields)).encode(),
                  headers={"Content-Type": "application/json"})
    try:
        with urlopen(req, timeout=5) as response:
            assert expected == response.status
            return json.load(response)
    except HTTPError as exc:
        assert expected == exc.code


post(supplier="N", product="Flour")
post(expected=409, supplier="N", product="Flour")
post("/ship", 400, site="East", units="0")
post("/ship", site="East", units="5")
post("/ship", 409, site="East", units="5")
data = post("/recall", reason="Test hold")
assert any(s["lot"] == code and s["units"] == 5 for s in data["shipments"])
post("/ship", 409, site="South", units="2")
post("/recall", 409, reason="Hold")
