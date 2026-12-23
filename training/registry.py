"""只读取本机课程程序生成的权重。未通过兼容性检查时不改动正在用的模型。"""

from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json

import torch

from training.corpus import digest
from training.lora import ALPHA, RANK, TARGETS, Adapted, adapter_names, attach, original
from training.tiny import WIDTH, WINDOW, HIGH, NORMAL, TEMPLATE, Tiny, state_hash

PAIR = Path(".local/pair")
BUNDLE = Path(".local/adapter")


def contract(model, vocab):
    return {"base": state_hash(model.state_dict()), "vocab": digest(vocab),
            "architecture": "tiny-single-head-v1", "torch": str(torch.__version__),
            "width": WIDTH, "window": WINDOW, "template": TEMPLATE,
            "labels": [NORMAL, HIGH], "rank": RANK, "alpha": ALPHA, "layers": list(TARGETS)}


def export(folder, base, vocab, chosen, report):
    run = report["lora"]
    key = contract(base, vocab)
    if (key["base"] != run["base"] or key["vocab"] != report["vocab"]
            or key["template"] != run["template"] or key["rank"] != report["rank"]
            or key["alpha"] != report["alpha"] or key["layers"] != report["targets"]
            or key["torch"] != report["torch"]):
        raise ValueError("训练清单不匹配")
    if state_hash(chosen) != run["best"]["digest"]:
        raise ValueError("选定的检查点不匹配")
    weights = {k: chosen[k].detach().clone() for k in sorted(adapter_names())}
    folder.mkdir(exist_ok=True, parents=True)
    file = folder / "delta.pt"
    torch.save(weights, file)
    data = file.read_bytes()
    manifest = {"id": "pay-risk-1", "contract": key, "step": run["best"]["step"],
                "weights": state_hash(weights), "bytes": len(data), "fileHash": sha256(data).hexdigest()}
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def install(model, vocab, folder, expected):
    manifest = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    if manifest != expected or manifest.get("contract") != contract(model, vocab):
        raise ValueError("登记、基座、词表或模板不兼容")
    data = (folder / "delta.pt").read_bytes()
    if len(data) != manifest["bytes"] or sha256(data).hexdigest() != manifest["fileHash"]:
        raise ValueError("适配器文件不匹配")
    weights = torch.load(BytesIO(data), map_location="cpu", weights_only=True)
    if set(weights) != adapter_names() or state_hash(weights) != manifest["weights"]:
        raise ValueError("适配器参数不匹配")
    if type(model) is not Tiny or any(not isinstance(getattr(model, name), torch.nn.Linear)
                                      for name in TARGETS):
        raise ValueError("只接受未改装的教学模型")
    # 在临时模型上完成形状、类型、有限性检查，全部成功后才把旁路安装到原层。
    scratch = attach(Tiny(len(vocab)))
    for name, target in scratch.named_parameters():
        if name in weights:
            tensor = weights[name]
            if (tensor.shape != target.shape or tensor.dtype != target.dtype
                    or not torch.isfinite(tensor).all()):
                raise ValueError("适配器形状或数值异常")
            target.requires_grad_(False)
            target.copy_(tensor)
    for name in TARGETS:
        layer = getattr(scratch, name)
        layer.base = getattr(model, name)
        setattr(model, name, layer)
    model.eval().requires_grad_(False)
    return manifest["id"]


def remove(model, expected):
    if (not all(isinstance(getattr(model, name), Adapted) for name in TARGETS)
            or state_hash(original(model)) != expected["contract"]["base"]):
        raise ValueError("未装入或基座有变化")
    for name in TARGETS:
        setattr(model, name, getattr(model, name).base)
    return model.eval()
