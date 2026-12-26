import json
import sys
import urllib.request
from urllib.error import HTTPError


def send(conflict=False, **data):
    body = json.dumps(data).encode()
    url = "http://127.0.0.1:"+ (sys.argv[1] if len(sys.argv)>1 else "8104") + "/api"
    try:
        req = urllib.request.Request(url,body,{"Content-Type":"application/json"})
        with urllib.request.urlopen(req,timeout=10) as response:
            assert not conflict
            return json.load(response)
    except HTTPError as exc:
        if not conflict or exc.code!=409:
            raise


item=send(client="Demo",lines=[dict(label="Parts",qty=2,cents=450)])["invoices"][0]
assert item["balance"]==900
payment=send(invoice=item["id"],amount=400)
assert payment["invoices"][0]["balance"]==500
send(True,invoice=item["id"],amount=501)
assert send(invoice=item["id"],amount=500)["invoices"][0]["balance"]==0
print("Invoice checks passed")
