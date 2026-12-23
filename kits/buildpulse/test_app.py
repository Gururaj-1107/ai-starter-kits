import unittest
import tempfile
import app


class Stability(unittest.TestCase):
    def test_replay_and_rollback(self):
        with tempfile.TemporaryDirectory() as root:
            app.DB = root+'/sample.duckdb'
            a = app.Result(run='a', test='checkout', commit='v1', passed=False, ms=20)
            b = a.model_copy(update=dict(run='b', passed=True, ms=80))
            app.ingest([a,b])
            row = app.ingest([a,b])[0]
            self.assertEqual((row['runs'],row['delta'],row['flaky']), (2,60,True))
            with self.assertRaises(app.HTTPException):
                app.ingest([a.model_copy(update=dict(run='c')), b.model_copy(update=dict(ms=42))])
            self.assertEqual(app.ingest(), [row])
