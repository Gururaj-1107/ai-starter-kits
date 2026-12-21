from app import replace, summary
import unittest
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
