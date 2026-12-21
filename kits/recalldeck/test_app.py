from tempfile import TemporaryDirectory
from unittest import TestCase
from app import app, database


class Deck(TestCase):
    def test_review(self):
        with TemporaryDirectory() as folder:
            app.config.update(DB=folder+"/deck.db")
            client = app.test_client()
            sample = {"front": "Q", "back": "A"}
            self.assertEqual(client.post("/cards", json={}).status_code, 422)
            self.assertEqual(client.post("/cards", json=sample).status_code, 200)
            self.assertEqual(client.post("/cards", json=sample).status_code, 409)
            response = {"remembered": True, "attempts": 0}
            self.assertIsNone(client.post("/review/1", json=response).json["next"])
            self.assertEqual(client.post("/review/1", json=response).status_code, 409)
            self.assertEqual(client.get("/cards").json["correct"], 1)
            with database() as db:
                self.assertEqual(db.execute("SELECT gap FROM cards").fetchone()[0], 2)
