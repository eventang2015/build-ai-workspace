import math
import unittest

from training.step import data, risk, tokens


class Loop(unittest.TestCase):
    def test_manual(self):
        full = risk(0.3)
        first = full["first"]
        self.assertAlmostEqual(first["loss"], math.log(2))
        self.assertAlmostEqual(first["grad"]["weight"][1][0], -1 / 6)
        self.assertAlmostEqual(first["after"]["weight"][1][0], 0.05)
        self.assertLess(full["finalLoss"], full["losses"][0])
        self.assertEqual(len(full["mistakes"]), 33)
        self.assertEqual(full["mistakes"][:2], [3, 2])
        self.assertEqual(full["mistakes"][-1], 0)
        self.assertEqual(full["errors"], ["H"])
        self.assertTrue(set(data("train")[0]).isdisjoint(data("check")[0]))

    def test_no_step(self):
        moving, fixed = risk(0.3), risk(0.0)
        for field in ["scores", "loss", "grad", "before"]:
            self.assertEqual(moving["first"][field], fixed["first"][field])
        self.assertEqual(fixed["first"]["before"], fixed["end"])
        self.assertEqual(len(set(fixed["losses"])), 1)
        self.assertEqual(fixed["mistakes"], [3] * 33)
        self.assertEqual(fixed["errors"], ["G"])

    def test_two_targets(self):
        run = tokens()
        self.assertEqual(run["targetIds"], [2, 3])
        self.assertEqual(run["predictedIds"], run["targetIds"])
        self.assertAlmostEqual(run["first"]["loss"], math.log(3))
        self.assertEqual(len(run["first"]["scores"]), 2)
        self.assertLess(run["finalLoss"], run["first"]["loss"])
