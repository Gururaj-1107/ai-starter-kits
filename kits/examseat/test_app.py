import unittest
import tempfile
from app import app


class Test(unittest.TestCase):
    def test_allocate(self):
        with tempfile.TemporaryDirectory() as tmp:
            app.config["DB"]=tmp+"/test.db"
            c=app.test_client()
            row=dict(slot="AM",ids="a,b",rooms="A:1")
            self.assertEqual(c.post("/api",json=row).status_code,409)
            row["rooms"]="A:1,B:1"
            self.assertEqual(c.post("/api",json=row).json[-1][-2:],["B",1])
            row.update(rooms="C:2",ids="c,b")
            self.assertEqual(c.post("/api",json=row).status_code,409)
            self.assertEqual(len(c.get("/api").json),2)


if __name__=="__main__":
    unittest.main()
