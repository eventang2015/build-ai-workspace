from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import torch

from training.corpus import load
from training.sft import fit
from training.tiny import (ASSISTANT, IGNORE, HIGH, NORMAL, Tiny, configure, example, collate,
                           objective, pretrain, restore, state_hash)


class SFT(unittest.TestCase):
    def setUp(self):
        configure()
        self.groups, self.vocab = load()
        self.rows = self.groups["train"]

    def test_shift(self):
        samples = [example(row, self.vocab) for row in self.rows]
        x, y = collate(samples)
        self.assertFalse(((x == HIGH) | (x == NORMAL)).any())
        self.assertTrue(((y != IGNORE).sum(1) == 1).all())
        self.assertTrue((x[y != IGNORE] == ASSISTANT).all())
        self.assertTrue((y[x == 0] == IGNORE).all())
        self.assertEqual(samples[0][1][-1], HIGH)
        with self.assertRaisesRegex(ValueError, "截断"):
            example(self.rows[0], self.vocab, limit=len(samples[0][0]))
        y[0] = IGNORE
        with self.assertRaisesRegex(ValueError, "每行至少需要一个预测目标"):
            objective(Tiny(len(self.vocab)), (x, y))

    def test_causal(self):
        model = Tiny(len(self.vocab)).eval()
        ids = torch.tensor([[2, 8, 9], [2, 8, 10]])
        scores = model(ids)
        torch.testing.assert_close(scores[0, :2], scores[1, :2])
        self.assertFalse(torch.equal(scores[0, 2], scores[1, 2]))

    def test_rebuild_and_choose(self):
        with TemporaryDirectory(dir=".local") as tmp:
            folder = Path(tmp)
            a = pretrain(self.vocab, folder / "a.pt")
            b = pretrain(self.vocab, folder / "b.pt")
            self.assertEqual(a["trained"], b["trained"])
            model = restore(folder / "a.pt", self.vocab)
            report = fit(model, self.groups, self.vocab, folder)
            self.assertEqual(report["start"], b["trained"])
            self.assertNotEqual(report["start"], state_hash(model.state_dict()))
            self.assertEqual(report["best"]["digest"], state_hash(model.state_dict()))
            self.assertEqual(report["restoredLoss"], min(c["loss"] for c in report["checkpoints"]))
            self.assertTrue(any(v > 0 for v in report["firstGrad"].values()))
