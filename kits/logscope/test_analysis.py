import unittest
from analysis import parse, patterns, SAMPLE

class Checks(unittest.TestCase):
    def test_patterns(self):
        self.assertEqual(patterns(parse(SAMPLE), ["ERROR"])["events"].to_list(), [2])
        self.assertTrue(patterns(parse(SAMPLE), []).is_empty())

    def test_invalid(self):
        for raw in (b"", SAMPLE.replace(b"ERROR", b"other"), SAMPLE.replace(b"orders", b"")):
            with self.assertRaises(ValueError):
                parse(raw)
