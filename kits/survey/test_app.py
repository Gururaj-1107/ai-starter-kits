from app import replace, summary
import unittest
from concurrent.futures import ThreadPoolExecutor
import tempfile
from pathlib import Path

class Survey(unittest.TestCase):
    def test_atomic_import(self):
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder)/"test.db")
            replace(b"group,score\nA,3\nA,5\nB,1",db)
            with self.assertRaises(ValueError):
                replace(b"group,score\nA,0",db)
            self.assertEqual(summary(db)[0]["mean"], 4)
            self.assertEqual(summary(db)[1]["distribution"], {1:1})

    def test_read_while_importing(self):
        with tempfile.TemporaryDirectory() as folder:
            db = str(Path(folder)/"test.db")
            sample = b"group,score\nDay,3\nDay,5"
            replace(sample, db)
            def visit(index):
                if index % 2:
                    replace(sample, db)
                return summary(db)[0]["mean"]
            with ThreadPoolExecutor(max_workers=4) as pool:
                self.assertEqual(list(pool.map(visit, range(12))), [4]*12)
