# 课程进度与复现记录

**修订版 `lesson-001-fix1`**　[本课讲义](../lessons/001/README.md)。先合上实现，按请求与响应契约写调用。用 `node lessons/001/practice.ts --reference` 对照自己的 `--mine`，再查缺字段、服务错误与合规错数。 原版 `lesson-001` 保留。以下原课记录按当时版本阅读。

[课程首页](../README.md) · [公开教学约定](../AGENTS.md) · [远端标签](https://github.com/eventang2015/build-ai-workspace/tags)

本页随提交冻结。当课提交号及下载回执在后续提交补记。下表只收录实际复验过的 GitHub ZIP。

| 标签与下载 | 提交 | 本地归档 | 远端提交与标签 | 下载复验 |
|---|---|---|---|---|
| [lesson-000](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-000.zip) | `f3a8587d61e3327f7d28503b15789f834e4bfbd9` | 通过 | 一致 | 自测通过，9 个文件一致 |

## [001 三张工单与第一份 AI 周报](../lessons/001/README.md) · lesson-001

- 前置 000。五条主线为统计与生成分工、TypeScript 请求、三行复核、命令行交付、客服交接迁移。沿用三单，增加 `npm start` 和 `npm run demo -- --model mock`。个人项目先选一项可核对事实。
- Windows x64，Node 24.21.0，npm 11.19.0。`npm test` 类型检查和 8 项测试通过，000 回归通过。PAY v1 / pay-v1 显式 Mock 一次 2.29 ms，原答 2 和 PAY-103，通过两项核验，程序交付事实句。报 3、漏报、换单沿用旧答均拒绝。客服交接一项完成，两项阻塞。
- 缓存离线安装通过。模拟无请求，真实停机检查尝试 1 次，32.82 ms 后报告 fetch failed，未交付。付费 API 费用 0。真实生成和超时留给 006。回放、低配硬件、扩展服务、真人及生产待验。下一课拆分统计、风险预测与现状叙述。

## [000 导读与起点自测](../lessons/000/README.md) · lesson-000

- 前置为基本编程。目标是给 PAY 负责人一份可人工复算的样稿。本次增加 `pay.json` 和 `node lessons/000/check.mjs`，作为后续回归起点。
- 五条主线依次为确定性计数、Node 内置读文件、反例断言、工单周报样稿、维修交接练习。个人项目暂试选题。
- Windows x64，Node 24.21.0，PAY 三单 v1。一次自测 2.76 ms，完成 2、阻塞 PAY-103，拒绝 3。副本改用正确数作反例时退出 1。迁移得到 R1、R3。无提示词和推理，API 调用与费用均为 0。
- 本地逻辑通过。归档、推送、下载见后续回执。模拟、回放、硬件适配、扩展服务、真人与生产均未测。本课无需这些条件。下一课接入候选周报。
