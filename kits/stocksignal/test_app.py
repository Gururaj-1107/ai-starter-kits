from app import Stock,reorder,store
import unittest
import tempfile


class Test(unittest.TestCase):
    def test_reorder(self):
        item=Stock(sku="Pen",units=8,lead=4,buffer=5,sales=[3,4,5,5,6,7])
        self.assertEqual(reorder(item),(25,17,6))
        with tempfile.TemporaryDirectory() as tmp:
            path=tmp+"/test.db"
            store(item,path)
            item.units=30
            store(item,path)
            self.assertEqual([r["qty"] for r in store(None,path)],[0])
        with self.assertRaises(ValueError):
            Stock(sku="Pen",units=-1,lead=4,buffer=0,sales=[])
