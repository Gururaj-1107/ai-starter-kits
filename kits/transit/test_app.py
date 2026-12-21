from unittest import TestCase
from tempfile import TemporaryDirectory
from app import ingest, summary


class TestSchedule(TestCase):
    def test_overnight(self):
        with TemporaryDirectory() as folder:
            db = folder + "/test.duckdb"
            args = ["stop_id,stop_name\n1,Park", "trip_id,route_id\nx,R"]
            times = "trip_id,stop_id,departure_time\nx,1,24:05:00"
            ingest(*args, times, db)
            for bad in [times.replace("24:", "48:"), times.replace("x,", "z,")]:
                with self.assertRaises(ValueError):
                    ingest(*args, bad, db)
            self.assertEqual(summary(db), [("R", "Park", 24, 1)])
