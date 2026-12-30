import unittest
from tempfile import TemporaryDirectory
import app


class TestUsage(unittest.TestCase):
    def test_import(self):
        with TemporaryDirectory() as d:
            app.DB = d+'/meter.duckdb'
            client = app.app.test_client()
            data = dict(csv='2026-01-01,2,8', flat=20, peak=30, off=10)
            for _ in range(2):
                result = client.post('/api', json=data).json
                self.assertEqual((result['flat'],result['timed']), (200,140))
            data['csv'] = '2026-01-02,4,2\ninvalid'
            self.assertEqual(client.post('/api', json=data).status_code,400)
            self.assertEqual(len(client.get('/api').json['history']),1)
