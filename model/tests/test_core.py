"""Run:  .venv/Scripts/python -m unittest discover -s tests"""

import json
import math
import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sampaimana.bands import band_key, representative_cm  # noqa: E402
from sampaimana.model import confidence, house_depth  # noqa: E402
from sampaimana.neighbour import neighbour_factor, report_error  # noqa: E402

APP = Path(__file__).resolve().parents[2] / "app"


class Bands(unittest.TestCase):
    def test_edges(self):
        self.assertEqual(band_key(0), "kering")
        self.assertEqual(band_key(24.9), "buku_lali")
        self.assertEqual(band_key(65), "pinggang")
        self.assertEqual(band_key(999), "kepala")
        self.assertEqual(band_key(representative_cm("lutut")), "lutut")


class House(unittest.TestCase):
    def test_floor_height(self):
        self.assertEqual(house_depth(80, 2), 46)
        self.assertEqual(house_depth(10, 3), 0)

    def test_confidence(self):
        self.assertEqual(confidence(30, 80, False), "tinggi")
        self.assertEqual(confidence(0, 200, False), "rendah")
        self.assertEqual(confidence(30, 40, True), "rendah")


class Neighbour(unittest.TestCase):
    W = dict(length_km=2.0, prior_k=2.0)

    def up(self, depth, expected, band=None, ch=1.0):
        return {"chainage_km": ch, "depth_cm": depth, "expected_cm": expected, "band": band}

    def test_no_reports(self):
        self.assertEqual(neighbour_factor(3, [], **self.W), 1.0)

    def test_upstream_raises_downstream(self):
        self.assertGreater(neighbour_factor(3, [self.up(90, 45)], **self.W), 1.0)

    def test_downstream_ignored(self):
        self.assertEqual(neighbour_factor(0.5, [self.up(90, 45)], **self.W), 1.0)

    def test_agreement_counts(self):
        one = neighbour_factor(2, [self.up(90, 45)], **self.W)
        three = neighbour_factor(2, [self.up(90, 45)] * 3, **self.W)
        self.assertGreater(three, one)

    def test_above_head_is_lower_bound(self):
        self.assertEqual(report_error(170, 250, "kepala"), 0.0)

    def test_matches_app(self):
        """The app (JS) and the backtest (Python) must compute the same factor."""
        reports = [self.up(90, 45), self.up(15, 40, ch=2.0), self.up(170, 300, "kepala", ch=0.5)]
        script = (
            "import('./src/lib/forecast.js').then(m => console.log(JSON.stringify("
            f"m.neighbourFactor(3.2, {json.dumps(reports)}, {{length_km: 2, prior_k: 2}}).factor)))"
        )
        try:
            out = subprocess.run(["node", "--input-type=module", "-e", script], cwd=APP, capture_output=True, text=True, timeout=30, shell=sys.platform == "win32")
        except FileNotFoundError:
            self.skipTest("node not installed")
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertTrue(math.isclose(float(out.stdout), neighbour_factor(3.2, reports, **self.W), rel_tol=1e-9))


if __name__ == "__main__":
    unittest.main()
