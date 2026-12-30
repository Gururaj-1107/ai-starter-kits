import unittest
from tempfile import TemporaryDirectory
import app


class TestSplit(unittest.TestCase):
    def test_payment(self):
        with TemporaryDirectory() as d:
            app.DB = d + '/test.db'
            expense = app.Entry(kind='expense', payer='Ana', other='Bo', cents=900, share=300)
            app.balances(expense)
            self.assertEqual(app.balances()['debts'], [['Bo', 'Ana', 300]])
            payment = app.Entry(kind='payment', payer='Bo', other='Ana', cents=300, share=0)
            self.assertEqual(app.balances(payment)['debts'], [])
            with self.assertRaises(app.HTTPException):
                app.balances(payment)
            self.assertEqual(len(app.balances()['history']), 2)
