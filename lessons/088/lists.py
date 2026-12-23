"""先用普通列表组批。只有 --compare 才导入 PyTorch。"""
import argparse
import json
from pathlib import Path


def read_rows(path):
    if path:
        rows = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    else:
        rows = []
        vocab = {}
        with Path("lessons/087/dev.jsonl").open(encoding="utf-8") as data:
            for _ in range(2):
                text = json.loads(next(data))["text"]
                ids = []
                for char in text:
                    if char not in vocab:
                        vocab[char] = len(vocab) + 1
                    ids.append(vocab[char])
                rows.append(ids)
    if not isinstance(rows, list) or len(rows) != 2:
        raise ValueError("请给出两行原始编号")
    for row in rows:
        if not isinstance(row, list) or len(row) < 2 or any(
            type(i) is not int or not 0 < i < 2**63 for i in row
        ):
            raise ValueError("每行至少两个正整数编号，填充之前不要写 0")
    return rows


def pad(rows):
    width = max(len(row) for row in rows)
    padded = []
    mask = []
    for row in rows:
        full = row + [0] * (width - len(row))
        padded.append(full)
        mask.append([token != 0 for token in full])
    return padded, mask


def show(rows, compare):
    padded, valid = pad(rows)
    by_row = [sum(row) for row in valid]
    by_col = [sum(row[i] for row in valid) for i in range(len(valid[0]))]
    print("编号", padded)
    print("有效", valid)
    print("每行", by_row, "每列", by_col)
    if not compare:
        return

    from training.batch import assemble, next_pairs
    ids, mask = assemble([{"ids": row} for row in rows])
    assert ids.tolist() == padded, "补齐后的编号不符"
    assert mask.tolist() == valid, "有效位置不符"
    assert mask.sum(dim=1).tolist() == by_row, "每行有效长度不符"
    assert mask.sum(dim=0).tolist() == by_col, "每列有效条数不符"
    x, y, active = next_pairs(ids, mask)
    for i, row in enumerate(rows):
        assert x[i][active[i]].tolist() == row[:-1]
        assert y[i][active[i]].tolist() == row[1:]
    print("LIST PASS", "有效目标", active.sum(dim=1).tolist())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--compare", action="store_true")
    parser.add_argument("file", nargs="?")
    args = parser.parse_args()
    show(read_rows(args.file), args.compare)
