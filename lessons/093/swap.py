import json
from pathlib import Path
from tempfile import TemporaryDirectory

from training.corpus import load
from training.registry import BUNDLE, PAIR, install
from training.restart import observe
from training.tiny import configure, restore, state_hash


def main():
    configure()
    groups, vocab = load()
    manifest = json.loads((BUNDLE / "manifest.json").read_text(encoding="utf-8"))
    model = restore(PAIR / "base.pt", vocab).eval().requires_grad_(False)
    before = state_hash(model.state_dict())
    wrong = vocab.copy()
    wrong[-2], wrong[-1] = vocab[-1], vocab[-2]
    print(len(vocab), vocab[-2:], wrong[-2:])
    with TemporaryDirectory(dir=".local") as directory:
        folder = Path(directory)
        (folder / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
        for words, failure in [(wrong, ValueError), (vocab, FileNotFoundError)]:
            try:
                install(model, words, folder, manifest)
            except failure as exc:
                if failure is ValueError and "不兼容" not in str(exc):
                    raise
                if failure is FileNotFoundError and Path(exc.filename).name != "delta.pt":
                    raise
                print(type(exc).__name__)
            else:
                raise AssertionError("不应装入")
            if state_hash(model.state_dict()) != before:
                raise AssertionError("拒绝后参数发生变化")
    proof = json.loads(Path(".local/restart.json").read_text(encoding="utf-8"))["results"]
    if observe(model, vocab, groups["valid"][0]["text"]) != proof["base"]:
        raise AssertionError("原始输出不一致")
    for name in ["base", "enabled", "removed"]:
        row = proof[name]
        print(name, row["label"], row["scores"], row["all"][:12])
    if proof["base"] != proof["removed"] or proof["enabled"]["all"] != proof["reference"]:
        raise AssertionError("装卸前后无法核对")


if __name__ == "__main__":
    main()
