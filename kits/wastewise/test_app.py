import tempfile
import unittest
from app import Day, diversion


class WasteTest(unittest.TestCase):
    def test_readings(self):
        with tempfile.TemporaryDirectory() as folder:
            path = folder + "/waste.duckdb"
            for weight, expected in [(1,75),(3,50)]:
                entry = Day(day="2026-01-02",recycling=2,compost=1,landfill=weight)
                diversion(entry,path)
                self.assertEqual(diversion(path=path)[0][-1],expected)
                self.assertEqual(len(diversion(path=path)),1)
        for n in [0,-1]:
            with self.assertRaises(ValueError):
                Day(day="2026-01-02",recycling=0,compost=0,landfill=n)
