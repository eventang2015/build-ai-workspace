# 修订版下载与复验

每一行对应一份单课快照，包含当课所需的完整源码及当次已修订的早期材料。需要的模型和依赖按快照首页准备。原始版本仍可在[原版进度表](progress.md)下载。发布后从 GitHub 下载复跑，结果在下一次更新补记。环境为 Windows x64、Node 24，测试进程限制外网并保留回环。真人、整机物理断网、低配设备和生产效果另验。

## [lesson-001-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-001-fix1.zip)　独立写出请求并区分协议与事实错误

先合上实现，按请求与响应契约写调用。用 `node lessons/001/practice.ts --reference` 对照自己的 `--mine`，再查缺字段、服务错误与合规错数。

[讲义](../lessons/001/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/b0aa3035198d77b8ba4d7dc5cc1ec99ca74b6350)　`b0aa3035198d77b8ba4d7dc5cc1ec99ca74b6350`。本地独立归档通过。验收覆盖 000、自测和类型检查、模拟正反例、换单、客服、停机、手写调用与错误候选。未在本课重跑模型。 下载待复验 lesson-001-fix1
