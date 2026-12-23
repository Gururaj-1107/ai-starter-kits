import unittest
from app import validate


class Quality(unittest.TestCase):
    def test_validation(self):
        result = validate(dict(contract="id:integer,day:date,team:text", key="id",
                               csv="id,day,other\n1,2025-02-29,x\n1,,y\n,2024-02-29,z"))
        self.assertEqual(result["missing"], {"id": 1, "day": 1})
        self.assertEqual(result["invalid"], {"day": 1})
        self.assertEqual(result["duplicates"], 1)
        self.assertEqual(result["missing_columns"], ["team"])
        self.assertEqual(result["extra_columns"], ["other"])

    def test_malformed(self):
        for data in ("id,id\n1,2", "id\n1,2", "id"):
            with self.assertRaises(ValueError):
                validate(dict(contract="id:text", key="id", csv=data))
