import unittest
import duckdb
from app import parse, report


class TestRetention(unittest.TestCase):
    def test_distinct_and_gap(self):
        with duckdb.connect() as db:
            db.execute("CREATE TABLE events(member VARCHAR, month DATE, segment VARCHAR)")
            data = parse("member,date,segment\na,2025-12-01,P\na,2025-12-05,P\nb,2025-12-01,B\na,2026-02-01,P")
            db.executemany("INSERT INTO events VALUES (?,?,?)", data)
            self.assertEqual(report(db)["table"], [["2025-12", 2, 100, 0, 50]])
            self.assertEqual(report(db, "P")["table"][0][-1], 100)

    def test_invalid(self):
        for row in ["a,2026-02-31,P", "a,2026-02-01,P\na,2026-01-01,B", ""]:
            with self.assertRaises(ValueError):
                parse("member,date,segment\n"+row)
