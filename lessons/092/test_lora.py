from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import torch

from training.lora import adapter_names, attach, audit, compare, snapshot
from training.tiny import Tiny, configure


class Adapters(unittest.TestCase):
    def test_zero_path(self):
        configure()
        model = Tiny(20)
        x = torch.tensor([[2, 7, 8, 3]])
        before = model(x)
        attach(model)
        torch.testing.assert_close(before, model(x), atol=0, rtol=0)
        self.assertEqual({k for k, p in model.named_parameters() if p.requires_grad}, adapter_names())
        with self.assertRaisesRegex(ValueError, "已装入"):
            attach(model)

    def test_detect_frozen_change(self):
        model = attach(Tiny(20))
        before = snapshot(model)
        with torch.no_grad():
            model.key.weight[0, 0] += 1
        with self.assertRaisesRegex(ValueError, "冻结"):
            audit(before, model, True)

    def test_same_start(self):
        with TemporaryDirectory(dir=".local") as folder:
            result = compare(Path(folder))
        full, side = result["full"], result["lora"]
        self.assertEqual(full["trainable"], 22406)
        self.assertEqual(side["trainable"], 1432)
        self.assertEqual(side["total"], 22406 + 1432)
        for result in (full, side):
            self.assertGreater(result["selectedBytes"], 0)
            self.assertGreater(result["checkpointBytes"], result["selectedBytes"])
        self.assertEqual(len(full["losses"]), len(side["losses"]))
        self.assertEqual(side["firstGrad"]["head.down.weight"], 0)
        self.assertGreater(side["firstGrad"]["head.up.weight"], 0)
        self.assertEqual({r["name"] for r in side["layers"] if r["changed"]}, adapter_names())
