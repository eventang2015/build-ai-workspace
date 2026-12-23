"""独立重放同一微型基座的前两步，不改动已有检查点。"""
from pathlib import Path
import torch
from training.corpus import load
from training.tiny import collate, configure, example, objective, restore, state_hash
from training.lora import attach, original, TARGETS
from training.sft import schedule


def replay(both_zero, layer):
    configure()
    groups, vocab = load()
    model = restore(Path(".local/pair/base.pt"), vocab)
    frozen = state_hash(model.state_dict())
    attach(model)
    if both_zero:
        with torch.no_grad():
            for name in TARGETS:
                getattr(model, name).down.weight.zero_()
    focus = getattr(model, layer)
    weights = {"A": focus.down.weight, "B": focus.up.weight, "base": focus.base.weight}
    optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad],
                                  lr=0.004, weight_decay=0)
    samples = [example(row, vocab) for row in groups["train"]]
    for step, indices in enumerate(schedule(len(samples))[:2], 1):
        before = {key: p.detach().clone() for key, p in weights.items()}
        optimizer.zero_grad(set_to_none=True)
        loss = objective(model, collate([samples[i] for i in indices]))
        loss.backward()
        grad = {key: None if p.grad is None else p.grad.norm().item()
                for key, p in weights.items()}
        optimizer.step()
        delta = {key: (p.detach() - before[key]).norm().item() for key, p in weights.items()}
        print("双零" if both_zero else "正常", layer, step, "grad", grad, "delta", delta)
        assert grad["base"] is None and delta["base"] == 0
        assert state_hash(original(model)) == frozen
        for name in ("A", "B"):
            should_move = not both_zero and (step == 2 or name == "B")
            if should_move:
                assert grad[name] > 0 and delta[name] > 0
            else:
                assert grad[name] == delta[name] == 0


if __name__ == "__main__":
    for target in ("head", "value"):
        replay(False, target)
        replay(True, target)
    print("TWO STEPS PASS")
