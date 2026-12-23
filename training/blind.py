"""按上课冻结的口径，在同一份材料上先产出预测，再由评分器揭示标签。"""

from hashlib import sha256
import json
import os
from pathlib import Path
import time

import torch

from training.corpus import ROOT, digest, load
from training.lora import scores
from training.meter import save
from training.registry import BUNDLE, PAIR, install, remove
from training.tiny import HIGH, NORMAL, IGNORE, configure, restore, state_hash, toy_batch

GATE = "43d04cfddde476123c0ba33ccf028ed9e59bb79c9132a7690ae531e3460a8489"


def policy():
    body = (ROOT / "lessons/093/gate.json").read_bytes()
    if sha256(body).hexdigest() != GATE:
        raise ValueError("验收条件已变化")
    return json.loads(body)


@torch.no_grad()
def predict(model, vocab, text):
    start = time.perf_counter_ns()
    logits = scores(model, vocab, text)
    if not torch.isfinite(logits).all():
        raise ValueError("输出非有限值")
    pair = logits[[NORMAL, HIGH]]
    selected = int(pair.argmax())
    return {"label": ["普", "高"][selected], "scores": pair.tolist(), "top": int(logits.argmax()),
            "us": (time.perf_counter_ns() - start) // 1000}


@torch.no_grad()
def old_task(model, vocab):
    start = time.perf_counter_ns()
    x, y = toy_batch(vocab)
    guess = model(x).argmax(-1)
    ok = (guess[y != IGNORE] == y[y != IGNORE]).tolist()
    return {"correct": ok, "us": (time.perf_counter_ns() - start) // 1000}


def run():
    configure()
    gate = policy()
    groups, vocab = load(final=True)
    if gate["events"] != digest(groups["holdout"]) or gate["vocab"] != digest(vocab):
        raise ValueError("留出事件或词表有变化")
    material = [(row["event"], row["text"]) for row in groups["holdout"]]
    control = json.loads((BUNDLE / "control.json").read_text(encoding="utf-8"))
    model = restore(PAIR / "base.pt", vocab).eval().requires_grad_(False)
    if state_hash(model.state_dict()) != control["manifest"]["contract"]["base"]:
        raise ValueError("原始基座已变")
    outputs = []
    for method in gate["tiny"]["methods"]:
        if method == "adapter":
            install(model, vocab, BUNDLE, control["manifest"])
            if state_hash(model.state_dict()) != control["selected"]:
                raise ValueError("适配器不匹配")
        rows = [{"event": event, "input": digest(text), **predict(model, vocab, text)}
                for event, text in material]
        outputs.append({"method": method, "version": state_hash(model.state_dict()),
                        "rows": rows, "old": old_task(model, vocab)})
    remove(model, control["manifest"])
    if state_hash(model.state_dict()) != outputs[0]["version"]:
        raise ValueError("未恢复原基座")
    print("PAIRED PASS", len(material), len(outputs[0]["old"]["correct"]))
    return {"gate": GATE, "events": gate["events"], "torch": str(torch.__version__),
            "base": control["manifest"]["contract"]["base"], "selected": control["selected"],
            "outputs": outputs}


if __name__ == "__main__":
    if os.environ.get("PAY_SCORE_FINAL") != "1":
        raise SystemExit("仅在最终评估时显式设置 PAY_SCORE_FINAL=1")
    save("paired", time.perf_counter(), run())
