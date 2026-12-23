from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import torch

from training.corpus import load
from training.lora import compare
from training.registry import export, install, remove
from training.tiny import restore, state_hash


class Mount(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = TemporaryDirectory(dir=".local")
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.folder = Path(cls.tmp.name)
        report = compare(cls.folder)
        _, cls.vocab = load()
        step = report["lora"]["best"]
        cls.base = cls.folder / "base.pt"
        selected = torch.load(cls.folder / "lora" / step["file"], map_location="cpu", weights_only=True)
        cls.manifest = export(cls.folder, restore(cls.base, cls.vocab), cls.vocab, selected, report)

    def test_incompatible(self):
        model = restore(self.base, self.vocab)
        before = state_hash(model.state_dict())
        wrong = self.vocab.copy()
        wrong[-2], wrong[-1] = wrong[-1], wrong[-2]
        with self.assertRaisesRegex(ValueError, "不兼容"):
            install(model, wrong, self.folder, self.manifest)
        self.assertEqual(state_hash(model.state_dict()), before)
        import json
        wrong_template = {**self.manifest,
                          "contract": {**self.manifest["contract"], "template": "other"}}
        other = self.folder / "other-template"
        other.mkdir()
        (other / "manifest.json").write_text(json.dumps(wrong_template), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "不兼容"):
            install(model, self.vocab, other, wrong_template)
        self.assertEqual(state_hash(model.state_dict()), before)
        with torch.no_grad():
            model.token.weight[0, 0] += 1
        with self.assertRaisesRegex(ValueError, "不兼容"):
            install(model, self.vocab, self.folder, self.manifest)

    def test_round_trip(self):
        model = restore(self.base, self.vocab)
        before = state_hash(model.state_dict())
        for _ in range(2):
            install(model, self.vocab, self.folder, self.manifest)
            with self.assertRaisesRegex(ValueError, "不兼容"):
                install(model, self.vocab, self.folder, self.manifest)
            remove(model, self.manifest)
            self.assertEqual(state_hash(model.state_dict()), before)

    def test_damaged(self):
        import shutil
        folder = self.folder / "damaged"
        folder.mkdir()
        shutil.copyfile(self.folder / "manifest.json", folder / "manifest.json")
        (folder / "delta.pt").write_bytes(b"broken")
        with self.assertRaisesRegex(ValueError, "文件"):
            install(restore(self.base, self.vocab), self.vocab, folder, self.manifest)
