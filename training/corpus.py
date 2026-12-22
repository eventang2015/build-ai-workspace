"""开发环境检查三份清单。训练入口只加载训练与验证，不打开留出文件。"""

import hashlib
import json
import re
import unicodedata
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "lessons/090"
SPECIAL = ["<pad>", "<unk>", "<user>", "<assistant>", "<end>", "<normal>", "<high>"]


def digest(value):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def read(name):
    if name not in {"train", "valid", "holdout"}:
        raise ValueError("未知分组")
    data = (FOLDER / (name + ".jsonl")).read_text(encoding="utf-8")
    return [json.loads(line) for line in data.splitlines()]


def label(row):
    votes = row["review"]
    if len(votes) != 2 or any(type(v) is not bool for v in votes):
        raise ValueError("需要两份布尔标注")
    if votes[0] == votes[1]:
        return votes[0]
    if not row.get("reason", "").strip() or type(row.get("decision")) is not bool:
        raise ValueError("标注分歧未复核")
    return row["decision"]


def clean(text):
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", text).casefold())


def shingles(text):
    s = clean(text)
    return {s[i:i+3] for i in range(len(s)-2)}


def validate(groups):
    assigned, labels, seen = {}, {}, set()
    texts = []
    for name, rows in groups.items():
        if not rows:
            raise ValueError("空集合")
        for row in rows:
            if row.get("permission") != "synthetic-course":
                raise ValueError("未获教学使用许可")
            event, source, version = row["event"], row["source"], row["version"]
            if (not isinstance(event, str) or not re.fullmatch(r"[RVZ]-[0-9]+", event)
                    or not isinstance(source, str) or not source.strip()
                    or type(version) is not int or version != 1):
                raise ValueError("事件来源或版本不符")
            if assigned.setdefault(event, name) != name:
                raise ValueError("同事件跨组")
            key = event, source, version
            if key in seen:
                raise ValueError("来源版本重复")
            seen.add(key)
            value = label(row)
            if labels.setdefault(event, value) != value:
                raise ValueError("改写标签冲突")
            spans = shingles(row["text"])
            if not spans or re.search(r"@|1[3-9]\d{9}", row["text"]):
                raise ValueError("内容过短或含联系方式")
            texts.append((event, spans))
    for (a, x), (b, y) in combinations(texts, 2):
        if a != b and len(x & y) / len(x | y) >= 0.80:
            raise ValueError("不同事件疑似重复，需核查来源")
    return {name: sorted({r["event"] for r in rows}) for name, rows in groups.items()}


def partition(rows, assignments):
    """按事先登记的事件归属分配所有来源，缺少登记则拒绝。"""
    grouped = {name: [] for name in ("train", "valid", "holdout")}
    for row in rows:
        group = assignments.get(row["event"])
        if group not in grouped:
            raise ValueError("未登记事件归属")
        grouped[group].append(row)
    validate(grouped)
    return grouped


def vocabulary(train):
    chars = sorted(set("".join(r["text"] for r in train)))
    return SPECIAL + chars


def encode(text, vocab):
    index = {v: i for i, v in enumerate(vocab)}
    return [index.get(char, index["<unk>"]) for char in text]


def record(groups):
    ids = validate(groups)
    return {name: {"events": ids[name], "rows": len(rows), "digest": digest(rows)}
            for name, rows in groups.items()}


def manifest():
    return json.loads((FOLDER / "manifest.json").read_text(encoding="utf-8"))


def load(*, final=False):
    locked = manifest()
    names = ("train", "valid", "holdout") if final else ("train", "valid")
    groups = {name: read(name) for name in names}
    for name, entry in record(groups).items():
        if locked["groups"][name] != entry:
            raise ValueError("数据与冻结清单不一致")
    vocab = vocabulary(groups["train"])
    if (locked["vocabulary"] != {"source": "train", "tokens": vocab, "digest": digest(vocab)}
            or locked["unknown"] != 1):
        raise ValueError("词表与冻结清单不一致")
    return groups, vocab


if __name__ == "__main__":
    import time
    from training.meter import save

    start = time.perf_counter()
    all_groups, tokens = load(final=True)
    checked = record(all_groups)
    overlaps = {a + "/" + b: len(set(checked[a]["events"]) & set(checked[b]["events"]))
                for a, b in combinations(checked, 2)}
    print("intersections", overlaps)
    for group, entries in checked.items():
        print(group, len(entries["events"]), "events", entries["rows"], "rows", entries["digest"])
    print("vocab", len(tokens), digest(tokens))
    print("verified", "event overlap", sum(overlaps.values()), "unknown", encode("🧭", tokens))
    save("split", start, {"groups": checked, "overlaps": overlaps, "vocabSize": len(tokens),
                          "vocabDigest": digest(tokens), "unknown": encode("🧭", tokens)})
