import tempfile
import unittest
from app import app


class ReviewTest(unittest.TestCase):
    def test_review(self):
        with tempfile.TemporaryDirectory() as folder:
            app.config["DB"]=folder+"/test.db"
            c=app.test_client()
            self.assertEqual(c.post("/api",json={}).status_code,400)
            c.post("/api",json=dict(venue="Library",feature="Ramp",note="West"))
            self.assertEqual(c.get("/api?feature=Lift").json,[])
            self.assertEqual(c.post("/api",json={"review":1}).json[0][-1],1)
            self.assertEqual(c.post("/api",json={"review":2}).status_code,404)
