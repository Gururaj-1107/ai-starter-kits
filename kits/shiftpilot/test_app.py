import unittest
import tempfile
from unittest.mock import patch
import app


class Shifts(unittest.TestCase):
    def test_coverage(self):
        with tempfile.TemporaryDirectory() as d, patch.object(app, "DB", d+"/test.db"):
            shift = app.Shift(day="2027-01-01", worker="Sam", available=8, until=17, start=9, end=13)
            self.assertEqual(list(app.assign(shift)["gaps"].values()), [[13,14,15,16]])
            for change in [{"worker":"sam"},{"start":7}]:
                with self.assertRaises(app.HTTPException):
                    app.assign(shift.model_copy(update=change))
            self.assertEqual(list(app.assign(shift.model_copy(update={"start":13,"end":17}))["gaps"].values()), [[]])
            self.assertEqual(len(app.view()["rows"]), 2)
