import unittest
from pathlib import Path
from app import process, sample, PdfReader, BytesIO, Image


class Documents(unittest.TestCase):
    def test_bundle(self):
        img = BytesIO()
        Image.new("RGB",(20,20)).save(img,"PNG")
        data,_ = process([sample(),img.getvalue()],"Build PDF","3,2",90)
        pages = PdfReader(BytesIO(data)).pages
        self.assertEqual(len(pages),2)
        self.assertEqual(pages[0].rotation,90)
        self.assertIn(b"Delivery",process([data],"Extract text","2",0)[0])
        self.assertRaises(ValueError,process,[sample()],"Build PDF","0",0)
        self.assertRaises(ValueError,process,[sample()]*9,"Preview","",0)
