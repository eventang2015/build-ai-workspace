import unittest

from training.corpus import digest, encode, load, manifest, read, partition, record, validate, vocabulary


class Split(unittest.TestCase):
    def test_three_sets_and_unknown(self):
        groups, vocab = load(final=True)
        self.assertEqual(record(groups), manifest()["groups"])
        self.assertEqual(list(map(len, groups.values())), [48, 8, 16])
        self.assertEqual(len({d["event"] for d in groups["train"]}), 24)
        for a, b in [("train", "valid"), ("train", "holdout"), ("valid", "holdout")]:
            self.assertTrue(set(r["event"] for r in groups[a]).isdisjoint(r["event"] for r in groups[b]))
        self.assertNotIn("🧭", vocab)
        self.assertEqual(encode("🧭", vocab), [1])
        self.assertEqual(digest(vocab), digest(vocabulary(read("train"))))

    def test_assign_whole_event(self):
        train, valid = read("train"), read("valid")
        # 自造留出项，只测试分组，不取用本课真实留出正文。
        last = {**valid[0], "event": "Z-900", "text": "演练版本说明已经按时提交。"}
        source = [train[0], valid[0], last, train[1]]
        split = {"R-001": "train", "V-1": "valid", "Z-900": "holdout"}
        groups = partition(source, split)
        self.assertEqual(groups["train"], [train[0], train[1]])
        with self.assertRaisesRegex(ValueError, "未登记"):
            partition(source + [train[2]], split)

    def test_rewrite(self):
        train = read("train")
        rewrite = {**train[0], "text": "换个说法，报告还没送到。"}
        with self.assertRaisesRegex(ValueError, "跨组"):
            validate({"train": train, "valid": [rewrite]})
        other = {**train[0], "event": "V-100", "text": train[0]["text"] + "！"}
        with self.assertRaisesRegex(ValueError, "疑似重复"):
            validate({"train": train, "valid": [other]})

    def test_permission_votes_and_contacts(self):
        train = read("train")
        for change, reason in [
            ({"permission": "unknown"}, "许可"),
            ({"source": " "}, "来源"),
            ({"version": True}, "版本"),
            ({"review": [False, True]}, "分歧"),
            ({"review": [False, False]}, "标签冲突"),
            ({"text": "交件联系人在备注中@"}, "联系方式"),
        ]:
            with self.assertRaisesRegex(ValueError, reason):
                validate({"train": [{**train[0], **change}] + train[1:]})

    def test_training_never_reads_final(self):
        from unittest.mock import patch
        with patch("training.corpus.read", wraps=read) as reader:
            groups, _ = load()
            self.assertEqual(set(groups), {"train", "valid"})
            self.assertEqual([c.args[0] for c in reader.call_args_list], ["train", "valid"])
