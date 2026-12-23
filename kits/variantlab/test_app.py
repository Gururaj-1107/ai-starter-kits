import unittest
from app import validate


class Tests(unittest.TestCase):
    def test_interval(self):
        row = validate(dict(a=100, aWins=5, b=100, bWins=10))
        self.assertAlmostEqual(row["difference"], .05)
        self.assertLess(row["low"], 0)
        self.assertGreater(row["high"], .05)

    def test_invalid(self):
        for n in (0, 4, True, 1.2):
            with self.assertRaises(ValueError):
                validate(dict(a=n, aWins=5, b=10, bWins=0))
