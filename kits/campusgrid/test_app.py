from unittest import TestCase
from tempfile import TemporaryDirectory
from app import solve, schedule


class TestSolver(TestCase):
    def test_locked(self):
        with TemporaryDirectory() as folder:
            db = folder + "/test.db"
            source = "Math,A,R1,8,10,1 2,2\nArt,A,R2,6,8,1 2,"
            solve(source, db)
            for bad in [source+"2", source.replace("8,10", "11,10"),
                        source.replace("Art,A,R2", "Art,B,R1")+"2"]:
                with self.assertRaises(ValueError):
                    solve(bad, db)
            self.assertEqual(schedule(db), [("Art","A","R2",1), ("Math","A","R1",2)])
