import unittest
from app import dictionary, compare


class LocaleChecks(unittest.TestCase):
    def test_compare(self):
        report = compare({"a":"{n} {n}", "b":"Cancel", "c":"{x} {y}"},
                         {"a":"{n}", "c":"{y} {x}", "d":"Extra"})
        self.assertEqual(report, dict(missing=["b"], broken=["a"], extra=["d"]))

    def test_reject(self):
        for raw in ['{"a":"x","a":"y"}', '{"a":2}', '{"a":"{oops"}', '[]']:
            with self.assertRaises(ValueError):
                dictionary(raw)
