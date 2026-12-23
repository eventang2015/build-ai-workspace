import json
import os
from pathlib import Path
import subprocess
import sys
import time

import torch

from training.corpus import digest, load
from training.lora import scores
from training.meter import save
from training.registry import BUNDLE, PAIR, contract, export, install, remove
from training.tiny import HIGH, NORMAL, configure, restore, state_hash


def observe(model, vocab, text):
    logits = scores(model, vocab, text)
    # 对业务二分类只比较两个标签分数，同时保留全词表无约束的第一名。
    pair = logits[[NORMAL, HIGH]]
    return {"model": state_hash(model.state_dict()), "top": int(logits.argmax()),
            "scores": pair.tolist(), "label": ["普", "高"][int(pair.argmax())],
            "all": digest(logits.tolist())}


def restart():
    configure()
    groups, vocab = load()
    check = json.loads((BUNDLE / "control.json").read_text(encoding="utf-8"))
    manifest = check["manifest"]
    model = restore(PAIR / "base.pt", vocab).eval().requires_grad_(False)
    if contract(model, vocab) != manifest["contract"]:
        raise ValueError("基座不兼容")
    first = groups["valid"][0]
    if digest(first["text"]) != check["input"]:
        raise ValueError("输入变化")
    before = observe(model, vocab, first["text"])
    version = install(model, vocab, BUNDLE, manifest)
    enabled = observe(model, vocab, first["text"])
    if enabled["all"] != check["reference"] or enabled["model"] != check["selected"]:
        raise RuntimeError("启用结果与训练选中点不一致")
    remove(model, manifest)
    after = observe(model, vocab, first["text"])
    if before != after or enabled["all"] == before["all"]:
        raise RuntimeError("启停核对失败")
    return {"worker": os.getpid(), "id": version, "event": first["event"],
            "base": before, "enabled": enabled, "removed": after}


def run():
    configure()
    groups, vocab = load()
    report = json.loads(Path(".local/lora.json").read_text(encoding="utf-8"))["results"]
    run = report["lora"]
    if run["data"] != digest(groups):
        raise ValueError("本次训练数据不符")
    model = restore(PAIR / "base.pt", vocab)
    point = PAIR / "lora" / f"step-{int(run['best']['step'])}.pt"
    weights = torch.load(point, map_location="cpu", weights_only=True)
    manifest = export(BUNDLE, model, vocab, weights, report)
    control = {"manifest": manifest, "input": digest(groups["valid"][0]["text"]),
               "reference": digest(run["probe"]), "selected": run["best"]["digest"]}
    (BUNDLE / "control.json").write_text(json.dumps(control, indent=2) + "\n", encoding="utf-8")
    raw = subprocess.check_output([sys.executable, "-m", "training.restart", "--worker"])
    evidence = json.loads(raw.decode("utf-8"))
    if os.getpid() == evidence["worker"]:
        raise RuntimeError("未启动新进程")
    print("ADAPTER PASS", manifest["bytes"], *[evidence[k]["label"] for k in ["base", "enabled", "removed"]])
    return {"exporter": os.getpid(), **control, **evidence}


if __name__ == "__main__":
    if sys.argv[1:] == ["--worker"]:
        print(json.dumps(restart()))
    elif not sys.argv[1:]:
        save("restart", time.perf_counter(), run())
    else:
        raise SystemExit("请直接执行模块")
