import tempfile
import unittest
from unittest.mock import patch
from app import app


class Quiz(unittest.TestCase):
    def test_attempt(self):
        with tempfile.TemporaryDirectory() as folder,patch("app.time.time",return_value=100) as clock:
            app.config["DB"]=folder+"/test.db"
            c=app.test_client()
            start=dict(action="start",size=1,seconds=30)
            c.post("/api",json=start)
            self.assertEqual(c.post("/api",json=start).status_code,400)
            r=c.post("/api",json=dict(action="submit",id=1,answers=["4"]))
            self.assertEqual(r.json["history"],[[1,1]])
            c.post("/api",json=start)
            clock.return_value=131
            self.assertEqual(c.get("/api").json["history"],[[0,1],[1,1]])
