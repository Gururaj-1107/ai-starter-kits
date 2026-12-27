import tempfile
import unittest
from app import app


class Clean(unittest.TestCase):
    def test_clean_csv(self):
        with tempfile.TemporaryDirectory() as d:
            app.config["DB"]=d+"/data.duckdb"
            c=app.test_client()
            r=c.post("/api", json={"csv":"a,b\n1,=x\n1,=x\n1,"})
            self.assertEqual(r.json, [[1,1,1]])
            self.assertEqual(c.post("/api", json={"csv":"a,a"}).status_code,400)
            self.assertIn(b"'=x",c.get("/clean.csv").data)
