import unittest
from pathlib import Path
from app import analyze
data = Path("samples/example.csv").read_bytes()


class Analysis(unittest.TestCase):
    def test_sample(self):
        html, csv = analyze(data)
        self.assertIn("IDs: none",html)
        self.assertIn("unassigned",analyze(data.rstrip()+b"\n12,77,10\n")[1])
        self.assertRaises(ValueError,analyze,data.replace(b"13.",b"93."))
        self.assertRaises(ValueError,analyze,b"bad")
