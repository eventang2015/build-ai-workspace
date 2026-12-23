"""基座可重建。只按验证损失选择检查点，不访问最终留出集。"""

import math
from pathlib import Path
import time

import torch

from training.corpus import load, digest
from training.meter import save
from training.tiny import (IGNORE, TEMPLATE, collate, configure, example, objective,
                           pretrain, restore, state_hash)

STEPS = 48
BATCH = 8


def schedule(n):
    rng = torch.Generator().manual_seed(910)
    if not n or n % BATCH:
        raise ValueError("教学样本应当凑成完整批次")
    order = []
    while len(order) < STEPS * BATCH:
        order.extend(torch.randperm(n, generator=rng).tolist())
    return [order[i:i+BATCH] for i in range(0, STEPS * BATCH, BATCH)]


@torch.no_grad()
def validate(model, data):
    model.eval()
    loss = objective(model, data).item()
    if not math.isfinite(loss):
        raise ValueError("验证损失不是有限数")
    return loss


def fit(model, groups, vocab, folder):
    configure()
    start = time.perf_counter()
    folder.mkdir(exist_ok=True, parents=True)
    train = [example(row, vocab) for row in groups["train"]]
    valid = collate([example(row, vocab) for row in groups["valid"]])
    batches = schedule(len(train))
    trainable = [p for p in model.parameters() if p.requires_grad]
    opt = torch.optim.AdamW(trainable, lr=0.004, weight_decay=0)
    before = state_hash(model.state_dict())
    losses, checkpoints = [], []
    initial_loss = validate(model, valid)
    for step, indices in enumerate(batches, 1):
        model.train()
        data = collate([train[i] for i in indices])
        opt.zero_grad(set_to_none=True)
        loss = objective(model, data)
        loss.backward()
        if step == 1:
            first_grad = {key: float(p.grad.norm()) for key, p in model.named_parameters()
                          if p.requires_grad}
        opt.step()
        losses.append(loss.item())
        if step % 6 == 0:
            path = folder / f"step-{step}.pt"
            score = validate(model, valid)
            torch.save(model.state_dict(), path)
            checkpoints.append({"step": step, "loss": score, "file": path.name,
                                "digest": state_hash(model.state_dict())})
    best = min(checkpoints, key=lambda c: (c["loss"], c["step"]))
    final = state_hash(model.state_dict())
    model.load_state_dict(torch.load(folder / best["file"], map_location="cpu", weights_only=True))
    restored = validate(model, valid)
    if (restored != best["loss"] or state_hash(model.state_dict()) != best["digest"]
            or before in (final, best["digest"]) or not any(first_grad.values())):
        raise RuntimeError("参数更新或检查点复核失败")
    x, y = train[0]
    return {"template": TEMPLATE, "order": digest(batches), "data": digest(groups),
            "start": before, "end": final, "input": x, "target": y,
            "mask": [int(t != IGNORE) for t in y], "firstGrad": first_grad,
            "trainable": sum(p.numel() for p in trainable), "total": sum(p.numel() for p in model.parameters()),
            "initialLoss": initial_loss, "losses": losses, "checkpoints": checkpoints,
            "best": best, "restoredLoss": restored, "ms": round(1000 * (time.perf_counter() - start), 3)}


def run():
    groups, vocab = load()
    folder = Path(".local/full")
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / "base.pt"
    base = pretrain(vocab, path)
    model = restore(path, vocab)
    if state_hash(model.state_dict()) != base["trained"]:
        raise RuntimeError("基座重载不一致")
    report = fit(model, groups, vocab, folder)
    print("mask", report["mask"])
    print("firstGrad", report["firstGrad"])
    print("SFT PASS", report["best"]["step"], report["restoredLoss"], report["trainable"])
    return {"torch": torch.__version__, "vocab": digest(vocab), "base": base, "fit": report}


if __name__ == "__main__":
    save("sft", time.perf_counter(), run())
