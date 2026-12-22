from concurrent.futures import ThreadPoolExecutor
import tempfile
import unittest
from app import profile, history


class Tests(unittest.TestCase):
    def test_profile(self):
        with tempfile.TemporaryDirectory() as d:
            db = d+'/p.db'
            result = history('id,city\n1,\n1,\n2,A', db)
            self.assertEqual((result['duplicates'], result['missing']['city']), (1, 2))
            self.assertEqual(result, history(db=db))
            self.assertEqual(history('id,name\n1,a', db)['removed'], ['city'])

    def test_concurrent_first_load_and_import(self):
        with tempfile.TemporaryDirectory() as d, ThreadPoolExecutor(4) as pool:
            db = d+'/fresh.duckdb'
            sample = 'id,area\n1,South'
            futures = [pool.submit(history, text, db) for text in [None, sample, None, sample]]
            for future in futures:
                future.result()
            self.assertEqual(history(db=db)['rows'], 1)

    def test_malformed(self):
        for bad in ['x,x\n1,2', 'foo\n1,2', 'x\n', '']:
            with self.assertRaises(ValueError):
                profile(bad)
