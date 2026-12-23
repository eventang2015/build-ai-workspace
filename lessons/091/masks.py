"""仅用两条手排短行，看清因果、有效位置与目标的区别。"""
import torch
from torch.nn import functional as F
from training.tiny import Tiny, configure, collate, objective, USER, ASSISTANT, HIGH, NORMAL, IGNORE, PAD


def run():
    configure()
    model = Tiny(12)
    short = ([USER, 7, 8, ASSISTANT], [IGNORE] * 3 + [HIGH])
    long = ([USER, 9, 10, 11, ASSISTANT], [IGNORE] * 4 + [NORMAL])
    x, y = collate([short, long])
    scores = model(x)
    scores.retain_grad()
    loss = F.cross_entropy(scores.flatten(0, 1), y.flatten(), ignore_index=IGNORE)
    torch.testing.assert_close(loss, objective(model, (x, y)))
    loss.backward()
    direct = scores.grad.norm(dim=-1)
    for i in range(x.size(1)):
        print(i+1, "有效", bool(x[0, i] != PAD), "因果允许", list(range(1, i+2)),
              "目标", y[0, i].item(), "输出梯度范数", direct[0, i].item())
    assert torch.equal(direct > 0, y != IGNORE)
    assert (direct[0] > 0).tolist() == [False, False, False, True, False]
    # 字甲 7 只出现一次，另一行不含 7。
    grad = model.token.weight.grad[7].norm().item()
    print("字甲嵌入梯度范数", grad)
    assert grad > 0
    changed = x.clone()
    changed[0, 2] = 11
    with torch.no_grad():
        later = model(changed)
        torch.testing.assert_close(scores[0, :2], later[0, :2], atol=0, rtol=0)
        assert not torch.equal(scores[0, 3], later[0, 3])

    bad = y.clone()
    bad[0, -1] = HIGH
    # 重算一遍并保留分数，以便只读错误位置的梯度。
    probe = scores.detach().requires_grad_()
    erroneous = F.cross_entropy(probe.flatten(0, 1), bad.flatten(), ignore_index=IGNORE)
    erroneous.backward()
    assert probe.grad[0, -1].norm() > 0
    print("MASK PASS", "误计填充后", probe.grad[0, -1].norm().item())


if __name__ == "__main__":
    run()
