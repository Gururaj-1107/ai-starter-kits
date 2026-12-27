import tempfile
import unittest
from app import Reading, emissions


class Test(unittest.TestCase):
    def test_emissions(self):
        d = dict(day="2026-02-01", resource="Fuel (L)", amount=100, factor=.4)
        with tempfile.TemporaryDirectory() as tmp:
            path = tmp+"/a.db"
            emissions(Reading(**d),path)
            self.assertEqual(emissions(path=path)["months"],[("2026-02",40)])
        d["factor"] = -1
        with self.assertRaises(ValueError):
            Reading(**d)


if __name__ == "__main__":
    unittest.main()
