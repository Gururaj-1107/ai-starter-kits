import unittest
from app import analyze


class Tests(unittest.TestCase):
    def report(self, rows):
        return analyze(dict(csv="second,value\n"+rows, period=2, low=2, high=6))

    def test_gaps(self):
        r = self.report("0,2\n4,6\n6,9")
        self.assertEqual((r["missing"], r["outside"]), (1, 1))

    def test_bad_input(self):
        for rows in ("0,2\n0,3", "2,nan", "3,2", "2,inf", ""):
            with self.assertRaises(ValueError):
                self.report(rows)
