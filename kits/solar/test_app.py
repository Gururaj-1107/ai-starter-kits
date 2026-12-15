import io
import tempfile
import unittest
from pathlib import Path

from app import app


class YieldTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        app.config.update(TESTING=True, DATABASE=str(Path(tmp.name) / "test.duckdb"))
        self.client = app.test_client()

    def upload(self, rows):
        data = ("day,array,actual_kwh,expected_kwh\n" + rows).encode()
        return self.client.post("/import", data={"file": (io.BytesIO(data), "test.csv")})

    def test_roundtrip(self):
        for _ in range(2):
            self.assertEqual(self.client.post("/import", data={"sample": "yes"}).status_code, 303)
        self.assertIn(b"80.0%", self.client.get("/").data)
        self.assertEqual(len(self.client.get("/readings.csv").data.splitlines()), 6)
        self.assertEqual(self.upload("2026-06-02,Canopy,24,21").status_code, 303)
        self.assertEqual(self.client.post("/import", data={"sample": "yes"}).status_code, 303)
        self.assertIn(b"100.0%", app.test_client().get("/").data)

    def test_import_errors_keep_dashboard_and_readings(self):
        self.upload("2026-06-02,Roof,1,2")
        for rows, status in [("bad", 400), ("x" * 256000, 413), ("x" * 300000, 413)]:
            response = self.upload(rows)
            self.assertEqual(response.status_code, status)
            self.assertIn(b'role="alert"', response.data)
            self.assertIn(b'50.0%', response.data)
            self.assertIn(b'Import CSV', response.data)

    def test_bad_batches_never_partially_apply(self):
        row = "2026-06-01,North,1,2"
        for invalid in (row, "2026-02-30,North,0,5", "2026-06-02,North,NaN,1",
                        "2026-06-02,=formula,0,3", "2026-06-02,North,1,0"):
            self.assertEqual(self.upload(row+"\n"+invalid).status_code, 400)
        self.assertEqual(len(self.client.get("/readings.csv").data.splitlines()), 1)
        self.assertEqual(self.client.post("/import", headers={"Origin": "https://other.test"}).status_code, 403)
