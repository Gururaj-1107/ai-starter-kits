import unittest
from zoneinfo import ZoneInfo
from app import instant, overlap


class TestWindows(unittest.TestCase):
    def test_dst(self):
        for value in ("2026-03-08T02:30", "2026-11-01T01:30"):
            with self.assertRaises(ValueError):
                instant(value, ZoneInfo("America/New_York"))

    def test_common_minutes(self):
        data = dict(azone="Asia/Kolkata", astart="2026-04-01T17:30", aend="2026-04-01T19:30",
                    bzone="UTC", bstart="2026-04-01T13:00", bend="2026-04-01T15:00")
        self.assertEqual(overlap(data)["minutes"], 60)
        data["bstart"] = "2026-04-01T14:00"
        self.assertEqual(overlap(data)["minutes"], 0)
        data["bend"] = data["bstart"]
        with self.assertRaises(ValueError):
            overlap(data)
