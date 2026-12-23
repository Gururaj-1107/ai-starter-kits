import unittest
import tempfile
import app


class Tracks(unittest.TestCase):
    def test_route(self):
        with tempfile.TemporaryDirectory() as root:
            app.DB = root+'/sample.db'
            client = app.app.test_client()
            track = client.post('/api',json='0,0,10\n0,1,45\n0,2,30').json
            self.assertEqual(track['climb'],35)
            self.assertAlmostEqual(track['meters'],222390,delta=2)
            for bad in ['0,0,0','nan,0,1\n0,0,0','100,0,0\n0,0,0']:
                self.assertEqual(client.post('/api',json=bad).status_code,422)
            self.assertEqual(client.get('/api').json,track)
