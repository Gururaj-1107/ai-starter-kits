import unittest
import tempfile
from app import app


class Tests(unittest.TestCase):
    def test_reference(self):
        with tempfile.TemporaryDirectory() as folder:
            app.config["DATABASE"] = folder + "/test.db"
            c = app.test_client()
            item = dict(title="A & B", author="Li", year="2020", shelf="UX", doi="10.1234/ABC")
            self.assertEqual(c.post("/api", json=item).status_code, 201)
            item["doi"] = "https://doi.org/10.1234/abc"
            self.assertEqual(c.post("/api", json=item).status_code, 409)
            self.assertIn(r"A \& B", c.get("/collection.bib?shelf=UX").text)
            self.assertEqual(c.get("/collection.bib?shelf=X").text, "")
            item["title"] = "{"
            self.assertEqual(c.post("/api", json=item).status_code, 400)
