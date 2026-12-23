"""只用训练数据的前两行演示同一事件被重编。"""
from training.corpus import read, shingles, validate


def check(left, right, expected):
    a, b = shingles(left["text"]), shingles(right["text"])
    result = "通过但漏检"
    try:
        validate({"train": [left], "valid": [right]})
    except ValueError as exc:
        result = str(exc)
    print(right["event"], len(a & b), len(a | b), result)
    if result != expected:
        raise AssertionError((result, expected))


def main():
    ticket, minutes = read("train")[:2]
    if ticket["event"] != minutes["event"]:
        raise AssertionError("没有取到同一事件")
    check(ticket, minutes, "同事件跨组")
    check(ticket, dict(ticket, event="V-999", text=ticket["text"] + "！"),
          "不同事件疑似重复，需核查来源")
    check(ticket, dict(minutes, event="V-999"), "通过但漏检")


if __name__ == "__main__":
    main()
