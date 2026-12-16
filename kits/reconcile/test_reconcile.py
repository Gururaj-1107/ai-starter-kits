import unittest
from io import BytesIO
from reconcile import load, compare

class Review(unittest.TestCase):
    def test_sample(self):
        report = compare(load("ledger.csv"), load("import.csv"))
        self.assertEqual(report["status"].to_list(), ["amount mismatch", "missing from import", "only in import"])
    def test_duplicate(self):
        with self.assertRaises(ValueError):
            load(BytesIO(b"id,cents\nA,1\nA,2"))

