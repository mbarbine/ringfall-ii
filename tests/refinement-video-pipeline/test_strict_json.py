# tests/refinement-video-pipeline/test_strict_json.py — Reject ambiguous and nonfinite private evidence.
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'tools/refinement-video'))
from integrity import load_json, write_json


class StrictJsonTests(unittest.TestCase):
    def decode(self, text):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'receipt.json'
            path.write_text(text, encoding='utf-8')
            return load_json(path)

    def test_duplicate_expiry_is_rejected(self):
        with self.assertRaises(ValueError):
            self.decode('{"expires_at":"2030-01-01T00:00:00Z","expires_at":"2030-01-02T00:00:00Z"}')

    def test_nested_escaped_duplicate_is_rejected(self):
        with self.assertRaises(ValueError):
            self.decode(r'{"clip":{"training_eligible":true,"training_\u0065ligible":false}}')

    def test_overflow_exponents_are_rejected(self):
        for value in ('1e9999', '-1e9999'):
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.decode('{"score":' + value + '}')

    def test_nonfinite_constants_remain_rejected(self):
        for value in ('NaN', 'Infinity', '-Infinity'):
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.decode(value)

    def test_finite_nested_values_and_writer_round_trip(self):
        self.assertEqual(self.decode('{"a":1e-8,"b":[{"a":-2.5e2},null,false]}'),
                         {'a': 1e-8, 'b': [{'a': -250.0}, None, False]})
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'receipt.json'
            receipt = {'expires_at': 'original', 'scores': [0, 1e308, -2.5], 'training_eligible': False}
            write_json(path, receipt)
            self.assertEqual(load_json(path), receipt)


if __name__ == '__main__':
    unittest.main()
