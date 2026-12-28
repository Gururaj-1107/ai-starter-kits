import tempfile
import unittest
import app


class Reservations(unittest.TestCase):
    def test_conflict_and_cancellation(self):
        with tempfile.TemporaryDirectory() as folder:
            app.DB = folder + "/test.db"
            slot = app.Slot(resource="Scope-1", day="2027-05-01", start=9, end=11)
            self.assertEqual(len(app.reserve(slot)), 1)
            block = slot.model_copy(update={"maintenance": True, "resource": "scope-1"})
            with self.assertRaises(app.HTTPException):
                app.reserve(block)
            app.reserve(slot.model_copy(update={"start": 11, "end": 12}))
            app.cancel(1)
            self.assertEqual(len(app.reserve(block)), 3)
            with self.assertRaises(app.HTTPException):
                app.cancel(1)
