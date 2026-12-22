"""Run against an isolated demo with no active LIGHT holds."""
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.request import Request, urlopen

base = 'http://127.0.0.1:' + (sys.argv[1] if len(sys.argv)>1 else '8089')


def request(path, amount=0, seconds=60):
    body = dict(sku='LIGHT', quantity=amount, seconds=seconds)
    req = Request(base+path, data=json.dumps(body).encode(), headers={'Content-Type':'application/json'})
    try:
        with urlopen(req, timeout=10) as result:
            return json.load(result)
    except HTTPError as error:
        return error.code


if __name__ == '__main__':
    assert request('/hold', -1) == 400
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda _: request('/hold', 5), range(2)))
    assert results.count(409) == 1, results
    winner = next(r['id'] for r in results if isinstance(r, dict))
    assert request('/cancel/'+str(winner)) == {'cancelled':1}
    assert request('/cancel/'+str(winner)) == 409
    assert 'id' in request('/hold', 6, 1)
    time.sleep(1.2)
    final = request('/hold', 6)
    assert request('/cancel/'+str(final['id'])) == {'cancelled':1}
    print('Concurrent holds, cancellation and expiry passed.')
