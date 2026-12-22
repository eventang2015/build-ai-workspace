"""在独立的 CPU 虚拟环境中运行。演示词表只服务于本批。"""

import argparse
import json
from pathlib import Path
import sys
import time

from training.meter import save
import torch
from torch.nn.utils.rnn import pad_sequence

ROOT = Path(__file__).resolve().parents[1]
PAD = 0


def first_two():
    with (ROOT / "lessons/087/dev.jsonl").open(encoding="utf-8") as file:
        rows = [json.loads(next(file)) for _ in range(2)]
    vocab = {}
    samples = []
    for row in rows:
        text = row["text"]
        ids = [vocab.setdefault(char, len(vocab) + 1) for char in text]
        samples.append({"id": row["id"], "text": text, "ids": ids})
    return samples


def validate(ids, mask):
    if ids.ndim != 2 or ids.shape != mask.shape:
        raise ValueError("编号与掩码都必须是同形的二维张量")
    if ids.dtype != torch.long or mask.dtype != torch.bool:
        raise TypeError("编号应为 int64，掩码应为 bool")
    if torch.any(ids < 0) or not torch.equal(mask, ids.ne(PAD)):
        raise ValueError("填充位置与编号不符")
    if ids.numel() == 0 or torch.any(mask.sum(dim=1) < 2):
        raise ValueError("每行至少要能组成一对")
    if torch.any(~mask[:, :-1] & mask[:, 1:]):
        raise ValueError("只接受右侧填充")


def next_pairs(ids, mask):
    validate(ids, mask)
    active = mask[:, :-1] & mask[:, 1:]
    return ids[:, :-1], ids[:, 1:], active


def assemble(rows):
    vectors = [torch.tensor(row["ids"], dtype=torch.long) for row in rows]
    ids = pad_sequence(vectors, batch_first=True, padding_value=PAD)
    mask = ids.ne(PAD)
    return ids, mask


def show(incorrect=False):
    if sys.prefix == sys.base_prefix or torch.version.cuda is not None:
        raise RuntimeError("请用独立的 CPU 虚拟环境")
    torch.set_num_threads(1)
    rows = first_two()
    ids, mask = assemble(rows)
    if incorrect:
        mask = mask[:, :-1]
    x, y, active = next_pairs(ids, mask)
    print("PyTorch", torch.__version__, ids.device, ids.dtype, mask.dtype)
    for row in rows:
        print(row["id"], row["text"], row["ids"])
    shapes = [[len(row["ids"])] for row in rows]
    print("before", shapes)
    print("shape", list(ids.shape), "lengths", mask.sum(dim=1).tolist())
    print("ids", ids.tolist())
    print("mask", mask.int().tolist())
    print("x", x.tolist())
    print("y", y.tolist())
    print("active", active.int().tolist())
    print("pairs", active.sum(dim=1).tolist())
    return {"torch": torch.__version__, "device": str(ids.device), "samples": rows,
            "before": shapes, "shape": list(ids.shape), "lengths": mask.sum(dim=1).tolist(),
            "x": x.tolist(), "y": y.tolist(), "pairs": active.sum(dim=1).tolist(),
            "ids": ids.tolist(), "mask": mask.int().tolist(), "active": active.int().tolist()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--bad-mask", action="store_true")
    args = parser.parse_args()
    start = time.perf_counter()
    save("batch", start, show(args.bad_mask))
