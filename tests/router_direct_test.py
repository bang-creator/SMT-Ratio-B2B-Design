"""Run from repo root with python3 -B -m unittest discover -s tests -p router_direct_test.py."""
import unittest
from pathlib import Path
from unittest.mock import patch as mock

from scripts import router_direct as direct


class DirectTests(unittest.TestCase):
    def test_scoped_replacement(self):
        lines = ["gap: 8px;\n", "gap: 8px;\n"]
        edit = {"old": "8px", "new": "12px"}
        diff = direct.patch("app/a.css", lines, 1, 2, edit)
        self.assertIn(" gap: 8px;\n-gap: 8px;\n+gap: 12px;", diff)
        with self.assertRaises(ValueError):
            direct.patch("app/a.css", lines, 0, 2, edit)

    def test_invalid_edit(self):
        for edit in [{}, {"old": "", "new": "a"}, {"old": "x", "new": "x"},
                     {"old": "x", "new": "z"*3001}, {"old": "x", "new": "y", "file": "other"}]:
            with self.subTest(edit=str(edit)[:40]), self.assertRaises(ValueError):
                direct.patch("app/a.css", ["x\n"], 0, 1, edit)

    def test_invalid_context(self):
        root = Path(__file__).resolve().parents[1]
        for spec in ["../secret:1-2", "tokens/tokens.json:1-5", "app/main.js:1-161", "app/main.js:0-5"]:
            with self.subTest(spec=spec), self.assertRaises(ValueError):
                direct.excerpt(root, spec)

    @mock("scripts.router_direct.request")
    def test_budget_before_network(self, send):
        root = Path(__file__).resolve().parents[1]
        with self.assertRaises(ValueError):
            direct.direct(root, None, None, "", "a"*12000, "app/main.js:1-2", None, False)
        send.assert_not_called()
