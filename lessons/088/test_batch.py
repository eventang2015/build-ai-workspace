import json
import sys
import subprocess
import unittest

import torch

from training.batch import ROOT, assemble, first_two, next_pairs


class Pairs(unittest.TestCase):
    def test_typescript_and_python(self):
        raw = subprocess.check_output(["node", "lessons/088/array.ts"], cwd=ROOT)
        rows = first_two()
        self.assertEqual(json.loads(raw), rows)
        ids, mask = assemble(rows)
        lengths = [len(r["text"]) for r in rows]
        self.assertNotEqual(*lengths)
        self.assertEqual(list(ids.shape), [2, max(lengths)])
        self.assertEqual(mask.sum(1).tolist(), lengths)
        x, y, active = next_pairs(ids, mask)
        for i, row in enumerate(rows):
            self.assertEqual(x[i, active[i]].tolist(), row["ids"][:-1])
            self.assertEqual(y[i, active[i]].tolist(), row["ids"][1:])

    def test_cli_rejects_wrong_mask(self):
        result = subprocess.run(
            [sys.executable, "-m", "training.batch", "--bad-mask"],
            cwd=ROOT, capture_output=True, encoding="utf-8",
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("ValueError: 编号与掩码都必须是同形", result.stderr)

    def test_three(self):
        ids = torch.tensor([[4, 2, 8, 0]])
        x, y, active = next_pairs(ids, ids.ne(0))
        self.assertEqual(list(zip(x[active].tolist(), y[active].tolist())), [(4, 2), (2, 8)])

    def test_fail_before_forward(self):
        ids, mask = assemble(first_two())
        with self.assertRaisesRegex(ValueError, "同形"):
            next_pairs(ids, mask[:, :-1])
        with self.assertRaises(TypeError):
            next_pairs(ids.float(), mask)
        with self.assertRaisesRegex(ValueError, "位置"):
            next_pairs(ids, ~mask)
        with self.assertRaisesRegex(ValueError, "右侧"):
            bad = torch.tensor([[1, 0, 2]])
            next_pairs(bad, bad.ne(0))
        with self.assertRaisesRegex(ValueError, "一对"):
            next_pairs(ids[:, :1], mask[:, :1])


if __name__ == "__main__":
    unittest.main()
