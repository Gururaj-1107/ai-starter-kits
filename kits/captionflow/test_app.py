import tempfile
import unittest
from unittest.mock import patch
from app import app, parse, export


class Tests(unittest.TestCase):
    def test_round_trip(self):
        cues = parse('WEBVTT\n\n00:01.200 --> 00:03.500\nA\nB')
        self.assertEqual(cues, [(1200, 3500, 'A\nB')])
        for vtt in (True, False):
            self.assertEqual(parse(export(cues, vtt)), cues)

    def test_overlap_preserves_previous(self):
        with tempfile.TemporaryDirectory() as d, patch('app.DB', d+'/c.db'):
            client = app.test_client()
            one = '00:01.000 --> 00:02.000\nHi'
            self.assertEqual(client.post('/cues', json={'text':one}).status_code, 200)
            self.assertEqual(client.post('/cues', json={'text':one+'\n\n'+one}).status_code, 422)
            self.assertEqual(client.get('/cues').json['count'], 1)
