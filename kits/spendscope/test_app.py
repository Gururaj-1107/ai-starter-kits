import unittest
import tempfile
import app


class Expenses(unittest.TestCase):
    def test_report(self):
        with tempfile.TemporaryDirectory() as folder:
            app.DB = folder + "/sample.duckdb"
            client = app.app.test_client()

            def post(action, **data):
                return client.post("/api", json=dict(action=action, month="2027-01", **data))

            header = "id,day,merchant,amount\n"
            sample = header + "1,2027-01-10,Metro,2.40\n"
            for _ in range(2):
                self.assertEqual(post("import", csv=sample).json["rows"], [["Other", 1, 240]])
            bad = header + "2,2027-01-11,Cafe,1\n1,2027-01-12,Metro,5"
            self.assertEqual(post("import", csv=bad).status_code, 400)
            self.assertEqual(post("map", merchant="Metro", category="Travel").json["rows"], [["Travel", 1, 240]])
            self.assertEqual(post("budget", budget="4").json["budget"], 400)
            self.assertEqual(client.get("/api?month=2027-02").json["rows"], [])
