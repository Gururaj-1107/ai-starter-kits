import unittest
from pathlib import Path
from app import analyze
data = Path("samples/example.csv").read_bytes()


class Analysis(unittest.TestCase):
    def test_sample(self):
        html, csv = analyze(data)
        self.assertEqual(len(csv.splitlines()),8)
        self.assertIn("2026-02-12",csv)
        self.assertIn("Holdout MAE",html)
        self.assertRaises(ValueError,analyze,data.replace(b"01-02",b"01-01"))
        self.assertRaises(ValueError,analyze,b"bad")
