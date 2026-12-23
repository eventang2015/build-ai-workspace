"""一个注意力头、一个前馈层。只在教学 CPU 环境使用。"""

from hashlib import sha256
from math import sqrt
from pathlib import Path
import sys

import torch
from torch import nn
from torch.nn import functional as F
from torch.nn.utils.rnn import pad_sequence

from training.corpus import encode, label

WIDTH, WINDOW = 32, 64
PAD, UNK, USER, ASSISTANT, END, NORMAL, HIGH = range(7)
IGNORE = -100
ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = "user-chars-assistant-risk-v1"


def configure():
    if sys.prefix == sys.base_prefix or torch.version.cuda is not None:
        raise RuntimeError("请使用 CPU 虚拟环境")
    torch.set_num_threads(1)
    torch.manual_seed(91)
    torch.use_deterministic_algorithms(True)


class Tiny(nn.Module):
    def __init__(self, vocab_size):
        super().__init__()
        self.token = nn.Embedding(vocab_size, WIDTH, padding_idx=PAD)
        self.position = nn.Embedding(WINDOW, WIDTH)
        self.query = nn.Linear(WIDTH, WIDTH)
        self.key = nn.Linear(WIDTH, WIDTH)
        self.value = nn.Linear(WIDTH, WIDTH)
        self.norm1 = nn.LayerNorm(WIDTH)
        self.ff = nn.Sequential(nn.Linear(WIDTH, WIDTH * 2), nn.GELU(), nn.Linear(WIDTH * 2, WIDTH))
        self.norm2 = nn.LayerNorm(WIDTH)
        self.head = nn.Linear(WIDTH, vocab_size)

    def forward(self, ids):
        t = ids.size(1)
        if t > WINDOW or t == 0:
            raise ValueError("长度越界")
        x = self.token(ids) + self.position(torch.arange(t))
        scores = self.query(x) @ self.key(x).transpose(1, 2) / sqrt(WIDTH)
        future = torch.ones(t, t, dtype=torch.bool).triu(1)
        weights = scores.masked_fill(future, float("-inf")).softmax(-1)
        # 仅右填充。任何有效位置都看不到其后的填充。
        hidden = self.norm1(x + weights @ self.value(x))
        return self.head(self.norm2(hidden + self.ff(hidden)))


def prefix(text, vocab):
    return [USER, *encode(text, vocab), ASSISTANT]


def example(row, vocab, limit=WINDOW):
    context = prefix(row["text"], vocab)
    answer = HIGH if label(row) else NORMAL
    tokens = (context + [answer])[:limit]
    if len(tokens) <= len(context):
        raise ValueError("截断后没有答案")
    # 与 088 一样先移位，最后一处输入是助手标记，目标恰好是答案。
    return tokens[:-1], [IGNORE] * (len(context) - 1) + [answer]


def collate(pairs):
    x, y = zip(*pairs)
    def pad(rows, fill):
        return pad_sequence([torch.tensor(r, dtype=torch.long) for r in rows],
                            batch_first=True, padding_value=fill)
    return pad(x, PAD), pad(y, IGNORE)


def objective(model, batch):
    x, y = batch
    if x.shape != y.shape or not (y != IGNORE).any(1).all():
        raise ValueError("每行至少需要一个预测目标")
    logits = model(x)
    return F.cross_entropy(logits.flatten(0, 1), y.flatten(), ignore_index=IGNORE)


def toy_batch(vocab):
    lines = (ROOT / "lessons/091/toy.txt").read_text(encoding="utf-8").splitlines()
    pairs = []
    for line in lines:
        tokens = [USER, *encode(line, vocab), END]
        pairs.append((tokens[:-1], tokens[1:]))
    return collate(pairs)


def state_hash(weights):
    h = sha256()
    for name, tensor in sorted(weights.items()):
        h.update(f"{name}:{tensor.dtype}:{tuple(tensor.shape)}:".encode())
        h.update(tensor.detach().cpu().contiguous().numpy().tobytes())
    return h.hexdigest()


def pretrain(vocab, path):
    configure()
    model = Tiny(len(vocab))
    initial = state_hash(model.state_dict())
    toy = toy_batch(vocab)
    opt = torch.optim.AdamW(model.parameters(), lr=0.005, weight_decay=0)
    losses = []
    for _ in range(32):
        opt.zero_grad(set_to_none=True)
        loss = objective(model, toy)
        loss.backward()
        opt.step()
        losses.append(loss.item())
    trained = state_hash(model.state_dict())
    if initial == trained:
        raise RuntimeError("预训练未更新")
    torch.save(model.state_dict(), path)
    return {"initial": initial, "trained": trained, "losses": losses,
            "bytes": path.stat().st_size, "unknown": int((toy[0] == UNK).sum())}


def restore(path, vocab):
    model = Tiny(len(vocab))
    model.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
    return model
