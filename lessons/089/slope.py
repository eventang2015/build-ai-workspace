"""让损失数值、手推链式法则和自动求导在同一点会合。"""
import argparse
import math
import torch
from torch.nn import functional as F
from training.step import data, initial


def compare(w):
    labels, x, y = data("train")
    layer = initial(2, 2)

    def loss_at(value):
        with torch.no_grad():
            layer.weight[1, 0] = value
            return F.cross_entropy(layer(x), y).item()

    left, middle, right = [loss_at(w + offset) for offset in (-0.01, 0, 0.01)]
    print("左、中、右", left, middle, right)
    numeric = (right - left) / 0.02

    manual = []
    for name, a, target in zip(labels, x[:, 0].tolist(), y.tolist()):
        h = w * a
        p = 1 / (1 + math.exp(-h))
        # 单独改变高风险分数，低风险分数仍是 0。
        def single(score):
            return math.log1p(math.exp(score)) - target * score

        slope = (single(h + 0.01) - single(h - 0.01)) / 0.02
        manual.append((p - target) * a)
        print(name, "分数到损失", slope, "权重到分数", a, "贡献", manual[-1])
        assert abs(slope - (p - target)) < 2e-6
    average = sum(manual) / len(manual)

    fresh = initial(2, 2)
    with torch.no_grad():
        fresh.weight[1, 0] = w
    F.cross_entropy(fresh(x), y).backward()
    automatic = fresh.weight.grad[1, 0].item()
    print("差分、手推、自动", numeric, average, automatic)
    assert abs(numeric - automatic) < 2e-6
    assert abs(average - automatic) < 1e-12
    if w == 0:
        assert abs(automatic + 1/6) < 1e-12
    print("学习率 0.3 和 0 对应的首步", w - 0.3 * automatic, w)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--weight", type=float, default=0.0)
    weight = parser.parse_args().weight
    if not -10 <= weight <= 10:
        parser.error("手算练习请用 -10 至 10 的有限值")
    torch.set_num_threads(1)
    compare(weight)
