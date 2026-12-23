"""给三处线性映射添加低秩旁路，保留原层。"""

from pathlib import Path
import time

import torch
from torch import nn

from training.corpus import digest, load
from training.meter import save
from training.sft import fit
from training.tiny import configure, prefix, pretrain, restore, state_hash

TARGETS = ("query", "value", "head")
RANK, ALPHA = 4, 8


class Adapted(nn.Module):
    def __init__(self, base):
        super().__init__()
        self.base = base
        self.down = nn.Linear(base.in_features, RANK, bias=False)
        self.up = nn.Linear(RANK, base.out_features, bias=False)
        nn.init.zeros_(self.up.weight)

    def forward(self, x):
        return self.base(x) + self.up(self.down(x)) * (ALPHA / RANK)


def attach(model):
    if not all(isinstance(getattr(model, name), nn.Linear) for name in TARGETS):
        raise ValueError("目标层不匹配或已装入适配器")
    model.requires_grad_(False)
    for name in TARGETS:
        setattr(model, name, Adapted(getattr(model, name)))
    return model


def adapter_names():
    return {f"{name}.{side}.weight" for name in TARGETS for side in ("down", "up")}


def original(model):
    return {key.replace(".base.", "."): p for key, p in model.state_dict().items()
            if key not in adapter_names()}


def snapshot(model):
    return {name: p.detach().clone() for name, p in model.named_parameters()}


def audit(before, model, partial):
    after = dict(model.named_parameters())
    if before.keys() != after.keys():
        raise ValueError("参数集合变化")
    allowed = adapter_names() if partial else set(before)
    table = []
    for name, param in after.items():
        trainable = name in allowed
        changed = not torch.equal(before[name], param.detach())
        if trainable != param.requires_grad or (not trainable and changed):
            raise ValueError("冻结或更新范围异常 " + name)
        table.append({"name": name, "size": param.numel(), "trainable": trainable, "changed": changed})
    if not any(row["changed"] for row in table):
        raise ValueError("没有参数发生变化")
    if partial and any(row["trainable"] and not row["changed"] for row in table):
        raise ValueError("存在未更新的适配参数")
    return table


@torch.no_grad()
def scores(model, vocab, text):
    model.eval()
    ids = torch.tensor([prefix(text, vocab)])
    return model(ids)[0, -1].clone()


def experiment(base_path, groups, vocab, partial):
    configure()
    model = restore(base_path, vocab)
    text = groups["valid"][0]["text"]
    initial = state_hash(model.state_dict())
    if partial:
        inputs = [row["text"] for row in groups["valid"]]
        initial_scores = [scores(model, vocab, item) for item in inputs]
        attach(model)
        for item, prior in zip(inputs, initial_scores):
            torch.testing.assert_close(scores(model, vocab, item), prior, atol=0, rtol=0)
    before = snapshot(model)
    folder = base_path.parent / ("lora" if partial else "full")
    report = fit(model, groups, vocab, folder)
    table = audit(before, model, partial)
    if partial:
        if initial != state_hash(original(model)):
            raise ValueError("基座改变")
        # 对每个留存的检查点复查冻结参数。
        for point in report["checkpoints"]:
            weights = torch.load(folder / point["file"], weights_only=True, map_location="cpu")
            for name in before.keys() - adapter_names():
                if not torch.equal(before[name], weights[name]):
                    raise ValueError("中间检查点冻结参数变化")
    report["checkpointBytes"] = sum((folder / c["file"]).stat().st_size for c in report["checkpoints"])
    report["selectedBytes"] = (folder / report["best"]["file"]).stat().st_size
    report.update({"base": initial, "layers": table, "fraction": report["trainable"] / report["total"],
                   "probe": scores(model, vocab, text).tolist()})
    return report


def compare(folder):
    groups, vocab = load()
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / "base.pt"
    base = pretrain(vocab, path)
    full = experiment(path, groups, vocab, False)
    lora = experiment(path, groups, vocab, True)
    for key in ["base", "data", "order", "template", "initialLoss", "mask", "target"]:
        if full[key] != lora[key]:
            raise ValueError("对照不一致 " + key)
    if full["base"] != base["trained"] or not lora["trainable"] < full["trainable"]:
        raise ValueError("起点或可训练数量不符")
    return {"torch": torch.__version__, "vocab": digest(vocab), "base": base,
            "rank": RANK, "alpha": ALPHA, "targets": list(TARGETS), "full": full, "lora": lora}


if __name__ == "__main__":
    start = time.perf_counter()
    result = compare(Path(".local/pair"))
    for key in ["full", "lora"]:
        row = result[key]
        print(key, row["trainable"], row["total"], row["fraction"], row["best"]["step"],
              row["restoredLoss"], row["ms"])
    save("lora", start, result)
    print("LORA PASS", result["lora"]["base"], result["lora"]["order"])
