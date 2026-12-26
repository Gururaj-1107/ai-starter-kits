import tempfile
import unittest
from datetime import date
from app import app


class Test(unittest.TestCase):
    def test_deadline(self):
        with tempfile.TemporaryDirectory() as tmp:
            app.config["DB"] = tmp + "/test.db"
            client = app.test_client()
            data = dict(name="Test", deadline=date.today().isoformat(), score=80, minimum=80)
            for score, status in [(80,"Eligible"), (79,"Below minimum")]:
                data["score"] = score
                self.assertEqual(client.post("/api", json=data).json[0]["status"], status)
            data["deadline"] = "2000-01-01"
            self.assertEqual(client.post("/api", json=data).json[0]["status"], "Closed")
            self.assertEqual(client.post("/api", json={}).status_code, 400)


if __name__ == "__main__":
    unittest.main()
