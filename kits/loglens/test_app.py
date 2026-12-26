import unittest
import tempfile
from app import Trace, stats


class Test(unittest.TestCase):
    def test_percentile(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = tmp + "/test.db"
            stats(Trace(route="/abc", durations=list(range(1,21))), path)
            self.assertEqual(stats(path=path)["routes"][0], ("/abc",20,19,20))
        with self.assertRaises(ValueError):
            Trace(route="/abc", durations=[-1])


if __name__ == "__main__":
    unittest.main()
