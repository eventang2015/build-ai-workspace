"""用同一个分类损失训练两种输出。"""

from pathlib import Path
import json
import time

import torch
from torch import nn
from torch.nn import functional as F

from training.batch import next_pairs
from training.meter import save

SOURCE = Path(__file__).resolve().parents[1] / "lessons/089/examples.json"


def data(split):
    samples = json.loads(SOURCE.read_text(encoding="utf-8"))[split]
    x = torch.tensor([s[2:4] for s in samples], dtype=torch.float64)
    y = torch.tensor([s[4] for s in samples], dtype=torch.long)
    return [s[0] for s in samples], x, y


def initial(width, classes):
    layer = nn.Linear(width, classes, dtype=torch.float64)
    nn.init.zeros_(layer.weight)
    nn.init.zeros_(layer.bias)
    return layer


def parameters(layer):
    return {key: value.tolist() for key, value in layer.named_parameters()}


def train(batch, targets, classes, lr, epochs):
    torch.manual_seed(89)
    model = initial(batch.shape[1], classes)
    optimizer = torch.optim.SGD(model.parameters(), lr=lr)
    losses = []
    mistakes = []
    first = {"before": parameters(model)}
    for step in range(epochs):
        optimizer.zero_grad(set_to_none=True)
        logits = model(batch)
        loss = F.cross_entropy(logits, targets)
        losses.append(loss.item())
        mistakes.append(logits.argmax(dim=1).ne(targets).sum().item())
        loss.backward()
        if step == 0:
            first["scores"] = logits.tolist()
            first["loss"] = loss.item()
            first["grad"] = {key: value.grad.tolist() for key, value in model.named_parameters()}
        optimizer.step()
        if step == 0:
            first["after"] = parameters(model)
            for key, value in model.named_parameters():
                before = torch.tensor(first["before"][key], dtype=value.dtype)
                gradient = torch.tensor(first["grad"][key], dtype=value.dtype)
                torch.testing.assert_close(value, before - lr * gradient, rtol=0, atol=1e-12)
    with torch.no_grad():
        final_scores = model(batch)
        final = F.cross_entropy(final_scores, targets).item()
        mistakes.append(final_scores.argmax(dim=1).ne(targets).sum().item())
    return model, {"lr": lr, "epochs": epochs, "first": first, "losses": losses,
                   "mistakes": mistakes, "end": parameters(model), "finalLoss": final}


def risk(lr):
    _, x, y = data("train")
    model, report = train(x, y, 2, lr, 32)
    ids, check_x, check_y = data("check")
    with torch.no_grad():
        predictions = model(check_x).argmax(dim=1).tolist()
    report["check"] = [
        {"id": name, "true": label, "predicted": pred}
        for name, label, pred in zip(ids, check_y.tolist(), predictions)
    ]
    report["errors"] = [r["id"] for r in report["check"] if r["true"] != r["predicted"]]
    return report


def tokens():
    # 0 只用作填充。1、2、3 分别表示“退款”“已”“签收”。
    ids = torch.tensor([[1, 2, 3, 0]])
    x, y, active = next_pairs(ids, ids.ne(0))
    batch = F.one_hot(x[active] - 1, num_classes=3).double()
    targets = y[active] - 1
    model, report = train(batch, targets, 3, 0.3, 8)
    with torch.no_grad():
        predicted = model(batch).argmax(dim=1) + 1
    return {**report, "inputIds": x[active].tolist(), "targetIds": y[active].tolist(),
            "predictedIds": predicted.tolist()}


if __name__ == "__main__":
    torch.set_num_threads(1)
    start = time.perf_counter()
    moving, fixed = risk(0.3), risk(0.0)
    word = tokens()
    print("first", moving["first"])
    for run in [moving, fixed]:
        print("mistakes", [(i, run["mistakes"][i]) for i in (0, 1, 8, 16, 32)])
        print("lr", run["lr"], "loss", run["finalLoss"], "errors", run["errors"])
    print("next", word["inputIds"], word["targetIds"], word["predictedIds"])
    save("step", start, {"torch": torch.__version__, "risk": moving, "frozen": fixed, "word": word})
