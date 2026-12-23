import json
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.error import HTTPError

url = 'http://127.0.0.1:' + (sys.argv[1] if len(sys.argv)>1 else '8090') + '/api'
code = uuid.uuid4().hex


def scan(event, state):
    body = json.dumps(dict(code=code,event=event,state=state)).encode()
    try:
        with urlopen(Request(url,body,{'Content-Type':'application/json'}),timeout=8) as response:
            return len(json.load(response))
    except HTTPError as error:
        return error.code


assert scan('a','Transit') == 409
assert scan('a','Received') == scan('a','Received') == 1
with ThreadPoolExecutor(2) as pool:
    assert sorted(pool.map(lambda key: scan(key,'Transit'), ['b','c'])) == [2,409]
assert scan('d','Exception') == 3
assert scan('e','Transit') == 4
assert scan('f','Delivered') == 5
assert scan('g','Exception') == 409
print('Replay, race, exception recovery and finality passed')
