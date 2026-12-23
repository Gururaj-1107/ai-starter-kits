import tempfile
import unittest
from app import app


class Tests(unittest.TestCase):
    def test_publication(self):
        with tempfile.TemporaryDirectory() as folder:
            app.config["DATABASE"] = folder + "/test.db"
            client = app.test_client()
            client.post("/api", json=dict(text="A|B", publish=True))
            client.post("/api", json=dict(text="C|D"))
            self.assertEqual(client.post("/api", json=dict(text="C|")).status_code, 400)
            self.assertEqual(client.get("/api").json["draft"], "C|D")
            self.assertEqual(client.get("/api/visit").json, dict(published="A|B"))
