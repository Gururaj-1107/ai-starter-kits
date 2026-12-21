from tempfile import TemporaryDirectory
from unittest import TestCase
from app import ingest, report


class Water(TestCase):
    def test_readings(self):
        with TemporaryDirectory() as folder:
            db = folder + "/water.duckdb"
            header = "meter,day,litres\n"
            rows = [f"A,2026-01-0{i},100" for i in range(1, 4)]
            ingest(header + "\n".join(rows + ["A,2026-01-04,155", "B,2026-01-04,200"]), db)
            self.assertEqual([x["flag"] for x in report(db)], [False]*3+[True,False])
            for bad in [rows[0], "A,2026-02-30,8", "B,2026-01-04,-1"]:
                with self.assertRaises(ValueError):
                    ingest(header + rows[0]+"\n"+bad, db)
            ingest(header+"A,2026-01-04,150", db)
            self.assertFalse(any(x["flag"] for x in report(db)))
