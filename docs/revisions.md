# 修订版下载与复验

学习请直接[按课号下载](../README.md#选课与下载)，每课只需一个包。以下每一项对应一份单课快照，包含当课所需的完整源码及当次已修订的早期材料。需要的模型和依赖按快照首页准备。[最新逐课实测和追问](revision-index.md)按课号排列。下文保留修订顺序，旧名称链接到历史提交，初版查[进度表](progress.md)。环境为 Windows x64、Node 24，测试进程限制外网并保留回环。真人、整机物理断网、低配设备和生产效果另验。

## [lesson-001-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-001-fix1.zip)　独立写出请求并区分协议与事实错误

先合上实现，按请求与响应契约写调用。用 `node lessons/001/practice.ts --reference` 对照自己的 `--mine`，再查缺字段、服务错误与合规错数。

[讲义](../lessons/001/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/b0aa3035198d77b8ba4d7dc5cc1ec99ca74b6350)　`b0aa3035198d77b8ba4d7dc5cc1ec99ca74b6350`。本地独立归档通过。验收覆盖 000、自测和类型检查、模拟正反例、换单、客服、停机、手写调用与错误候选。未在本课重跑模型。 GitHub ZIP 复验通过，22 个文件与本地归档逐一相同。主线提交 `346adaea6bbcaaf74561d07814c504f3074e6fa9`。

## [lesson-010-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-010-fix1.zip)　分两轮手算注意力和候选概率

先跑 `node lessons/010/axes.ts position`，再跑 `node lessons/010/axes.ts word`。追加一个未来位置，让两组数等长，判断各自下标。

[讲义](../lessons/010/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/88a3f8853ec35264dd28e0bb21f4264075b5f933)　`88a3f8853ec35264dd28e0bb21f4264075b5f933`。本地独立归档通过。验证手算、屏蔽与去掉屏蔽、词表不变、第四行变化、客服迁移和三单回归。数值来自教学层。 GitHub ZIP 复验通过，68 个文件与本地归档逐一相同。主线提交 `3c11e9d808130e726a2e405529cd0adbe33dbd99`。

## [lesson-018-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-018-fix1.zip)　让同一项目逐篇留下可复核的证据

用 [个人项目档案](https://github.com/eventang2015/build-ai-workspace/blob/lesson-018-fix1/docs/portfolio.md) 从 018 保存起点。`node --test lessons/018/portfolio.test.ts` 测试拒绝覆盖、跳篇、换题和丢记录。

[讲义](../lessons/018/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/64f5da510cafe2b6f19b94173105a8f2df038982)　`64f5da510cafe2b6f19b94173105a8f2df038982`。本地独立归档通过。本机 Qwen 评测、复算、维修样例与跨目录档案验证。文件检查不证明学员立项或答辩通过。 GitHub ZIP 复验通过，131 个文件与本地归档逐一相同。主线提交 `a674df841129915f92127d6f2d12ca3fb3b250e0`。

## [lesson-031-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-031-fix1.zip)　从原文地址到真实向量检索的三个停点

先测人工向量和 SQLite，再测 BGE，建库后执行 `node lessons/031/trace.ts`。用 029 的片段编号核对名次、撤回和回滚。

[讲义](../lessons/031/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/adb3d5f4572a08ad39ab9d9da7a269614a88ade4)　`adb3d5f4572a08ad39ab9d9da7a269614a88ade4`。本地独立归档通过。本机 BGE 编码新问题，复查原文、前五命中与失权，回归 BM25 及三单。命中率不能由两个示例外推。 本地归档 112 项根测试通过。两次新问法的目标排名分别为 2 和 30，撤回后均不可查。 GitHub ZIP 复验通过，263 个文件与本地归档逐一相同。主线提交 `583f08e7756e31d2047223b6d7d6c8ee70bd3e43`。

## [lesson-042-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-042-fix1.zip)　把三单、任务和时间线放在一张图里

用 `node lessons/042/join.ts` 复现只按项目连接的计数错误，再用两个知悉时点复查 T17。

[讲义](../lessons/042/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/06d67ec78bbe4c6fbf70e726f238739d3ef43f0f)　`06d67ec78bbe4c6fbf70e726f238739d3ef43f0f`。本地独立归档通过。验证错误连接放大计数、独立复算、补录前后规则版本与延期原因边界。 GitHub ZIP 复验通过，356 个文件与本地归档逐一相同。主线提交 `905496c9f049a1836ebb4fcd7eb1121bdf508acc`。

## [lesson-048-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-048-fix1.zip)　跟踪选材状态并用同一问题比较两条检索路径

`node lessons/048/compare.ts` 在同一份隔离样本上比较 035 与 048，分别核单选、双选和空选择。

[讲义](../lessons/048/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/8ac4edcc51aa43f6e2c03cf03b22fc53b408b1bd)　`8ac4edcc51aa43f6e2c03cf03b22fc53b408b1bd`。本地独立归档通过。BGE 同题复查，移除选材范围后确认断言能检出错误。工作台重跑上传、授权、浏览器与推理。 GitHub ZIP 复验通过，408 个文件与本地归档逐一相同。主线提交 `6b78166ef53d11dc7d0bd9f3f62d31b39064bb7b`。

## [lesson-052-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-052-fix1.zip)　把无指导任务卡和观察者记录分开

只交给新手一页任务卡。用 `node lessons/052/trial.ts` 查看空表，再用 `node --test lessons/052/trial.test.ts` 验统计边界。

[讲义](../lessons/052/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/dabdb6587ad547c1fe50b0bba7a67f39e6c69947)　`dabdb6587ad547c1fe50b0bba7a67f39e6c69947`。本地独立归档通过。本机工作台、分享与脚本回归，含受助者、退出、重复及关键错误注入的统计自测。未组织真人试用。 GitHub ZIP 复验通过，450 个文件与本地归档逐一相同。主线提交 `e5bbf53d586af0785210133e547c40cbdfc7b1a1`。

## [lesson-059-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-059-fix1.zip)　用三组独立预期检验停止条件，个人项目开放选型

先跟 PAY 比较手写与图，再跑 `node lessons/059/audit.mjs`，用独立预期查六条轨迹。个人项目可以只交一种实现。

[讲义](../lessons/059/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/a6ee66e866a947ec5c9d96644c18d6d57d83b906)　`a6ee66e866a947ec5c9d96644c18d6d57d83b906`。本地独立归档通过。本机模型补证、独立图测试和工作台回归通过。复核六条轨迹，识别两条人为追加的越界记录和一次故意写反的路由。 GitHub ZIP 复验通过，502 个文件与本地归档逐一相同。主线提交 `da4b743fbde90f49d99b2e436e56f725dde9461d`。

## [lesson-072-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-072-fix1.zip)　用排队时间判断个人项目是否需要并行

PAY 双进程保持不变。用 `node lessons/072/peak.mjs` 手算交接边界，再传入 .local/queue.json 比较实测。个人项目先验重投再决定并发。

[讲义](../lessons/072/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/1b6912fffc6c86e88d0bd222bf91a4c5c1e244eb)　`1b6912fffc6c86e88d0bd222bf91a4c5c1e244eb`。本地独立归档通过。队列、权限与工作台回归通过，实跑三个任务、三份回执，按起止事件复算峰值为二。人工等待不能用于推算吞吐量。 GitHub ZIP 复验通过，621 个文件与本地归档逐一相同。主线提交 `24ca2105ef46d6d337095b8c9e43b290eaaaddd4`。

## [lesson-080-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-080-fix1.zip)　对照只读查询和获准写入的实际请求

用 `node lessons/080/readonly.mjs` 查一份旧单并拒绝三次越界提议。个人项目根据原有承诺选择只读或受控写入。

[讲义](../lessons/080/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/ed6fea213a15d0333b804ca2f8225412b60b7733)　`ed6fea213a15d0333b804ca2f8225412b60b7733`。本地独立归档通过。在独立库和本机回环接收端验证一次 GET、零次 POST，注入同号同参 POST 能被识别。PAY 丢响应、权限与工作台回归通过。 GitHub ZIP 复验通过，693 个文件与本地归档逐一相同。主线提交 `1dd4982b5b88224587c5c72e646959078944e07b`。

## [lesson-088-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-088-fix1.zip)　先用纯 Python 列表填充，再逐位比对张量

先运行 `& $py -m lessons.088.lists`，预测两个方向的计数，再加 --compare 验证。支持传入自选项目的两行编号。

[讲义](../lessons/088/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/334ba285db574dff56ade2d7f922c6de569affe8)　`334ba285db574dff56ade2d7f922c6de569affe8`。本地独立归档通过。独立 CPU 环境通过列表、张量、相邻目标对照及错误掩码测试，自选格式可读，预填零被拒绝。权限和工作台回归通过。 GitHub ZIP 复验通过，764 个文件与本地归档逐一相同。主线提交 `cf330f056895da09904cd64c93ad66af4501e42c`。

## [lesson-089-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-089-fix1.zip)　用两次损失测量推到链式法则

从 004 的左右试探出发。`& $py -m lessons.089.slope` 分别核算分数和权重对损失的影响，再与自动求导比较。

[讲义](../lessons/089/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/1a20a16550fe8f924816635e32b6e1ffd7bd8e4a)　`1a20a16550fe8f924816635e32b6e1ffd7bd8e4a`。本地独立归档通过。在初值 0、0.4 运行差分、手推和自动梯度对照，另验学习率 0.3 与 0 的训练、下一词预测及工作台回归。 GitHub ZIP 复验通过，771 个文件与本地归档逐一相同。主线提交 `5498d64224bb8aa70a0d1918f48b770690b14f5e`。

## [lesson-091-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-091-fix1.zip)　把可见范围、填充与计分画在同一条短记录上

用 `& $py -m lessons.091.masks` 观察正文输出和输入嵌入两处梯度，换未来字、给空位错标，再重建微型基座做监督训练。

[讲义](../lessons/091/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/41b3c55530c0402e9dc6ae42bb107c02194b4dd3)　`41b3c55530c0402e9dc6ae42bb107c02194b4dd3`。本地独立归档通过。CPU 逐位梯度检查、未来字替换、错误计分反例、微型基座训练与检查点重载通过，另跑权限与工作台回归。 GitHub ZIP 复验通过，788 个文件与本地归档逐一相同。主线提交 `36a0b17edd0970114a471bd3f93f85eff684f857`。

## [lesson-092-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-092-fix1.zip)　沿链式法则跟踪适配器的两次更新

执行 training.lora 后，用 `& $py -m lessons.092.twosteps` 比较正常与双零初始化，分开记录冻结、零梯度与参数变化。

[讲义](../lessons/092/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/4261c4f83cc53310e134f5d773f36e23b3585e46)　`4261c4f83cc53310e134f5d773f36e23b3585e46`。本地独立归档通过。本机 CPU 全量与低秩监督训练、head 和 value 两步重放、双零反例、基座冻结核对及工作台回归通过。 GitHub ZIP 复验通过，794 个文件与本地归档逐一相同。主线提交 `a4c9d2dd9351a301d671b9dfca59fed03c474b7f`。

## [lesson-099-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-099-fix1.zip)　区分调查和交付，独立补入交样原句并重审

先跑 `node qa/graduate.mjs` 核对只改第三段的原交付，再运行 `node lessons/099/supplement.mjs`，查明 v5 没有写进哪条约定。

[讲义](../lessons/099/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/a86056df7c9b2032941b0ff1ed4b36e9510c21a4)　`a86056df7c9b2032941b0ff1ed4b36e9510c21a4`。本地独立归档通过。实跑主任务、独立故障回归与本机补证任务。v5 保持原验收，另库 v6 绑定纪要第 2 页、旧确认冲突、新版重审，补证实验零交付。 GitHub ZIP 复验通过，851 个文件与本地归档逐一相同。主线提交 `dbc7080e6e41328e5dae11df7f91c83d5abd6a88`。

## [lesson-100-fix1](https://github.com/eventang2015/build-ai-workspace/commit/29f0b605c3fecc77e4fbc3876129908d197b3167)　重跑最初的编号反例，让独立复核人沿原题查档

运行 `node lessons/100/trace.ts` 查看证据边界。把 018 的 R2 带回本机交付实验，另由复核人抽查跨篇记录、未见输入与最终决定。

[讲义](../lessons/100/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/29f0b605c3fecc77e4fbc3876129908d197b3167)　`29f0b605c3fecc77e4fbc3876129908d197b3167`。本地独立归档通过。实跑公开批次和 R2BACK，核对原题、接收结果、超时、撤权、错题拒绝与档案缺项。PAY 回归通过。没有代学员完成个人答辩，真人复核待验。 GitHub ZIP 复验通过，869 个文件与本地归档逐一相同。主线提交 `9aa377a699cb46f9dd0151473907c7178674f51d`。

## [lesson-000-fix1](https://github.com/eventang2015/build-ai-workspace/commit/202baeb2fe76bb3d90b2ffb07cd12eeef8b2f73c)　把第一条命令变成一次可以复现的自测

先认准当前快照和运行根目录。仅需 Node 24，试着使正反测试从成功变为失败，再恢复。

[讲义](../lessons/000/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/202baeb2fe76bb3d90b2ffb07cd12eeef8b2f73c)　`202baeb2fe76bb3d90b2ffb07cd12eeef8b2f73c`。本地独立归档通过。新目录无依赖运行成功。只在临时副本改动反例，实际退出码依次为 0、1、0。 GitHub ZIP 复验通过，9 个文件与本地归档逐一相同。主线提交 `386277cc7d74a5385b4bd4d8ddafde34c49bbaf4`。

## [lesson-002-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-002-fix1.zip)　让模板和本机模型解释同一个判断

先跑 `node lessons/002/explain.ts` 观察固定句子和错例。按 006 准备本机服务后加 --qwen，比对生成候选与程序采用的正文。

[讲义](../lessons/002/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/c2ae01748ea805661c61dabddd1a759bb79d3896)　`c2ae01748ea805661c61dabddd1a759bb79d3896`。本地独立归档通过。三张卡、截止边界和拒绝路径通过。借用本机 CPU 服务分别运行模板、故意越界的候选与实际 Qwen 生成，后两者均不改变事实判断。 GitHub ZIP 复验通过，27 个文件与本地归档逐一相同。主线提交 `24a76cae75e846764369e05d1e946fe47b52889c`。

## [lesson-003-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-003-fix1.zip)　先封存再评分，改阈值另给两张单

从 `node lessons/003/lock.ts first` 开始，先对四单封存预测，调参后另用两单比较。两轮分开报告。

[讲义](../lessons/003/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/f439380f68fc83311b5a855b786c21eb78322992)　`f439380f68fc83311b5a855b786c21eb78322992`。本地独立归档通过。实测两轮封存、评分、重复写入拒绝和旧实验去除完成日期前后的一致性。 GitHub ZIP 复验通过，34 个文件与本地归档逐一相同。主线提交 `fe207a0e524dbce20de66d0aff304f2edb25e6b4`。

## [lesson-004-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-004-fix1.zip)　比较错单数和平方损失对小扰动的反应

运行 `node lessons/004/contrast.ts`，用同一组权重同时观察两种指标，解释哪一种能指导下一步。

[讲义](../lessons/004/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/7258e672c47b71604ae76667b2089911219d3e5d)　`7258e672c47b71604ae76667b2089911219d3e5d`。本地独立归档通过。三点损失与错批数、容差边界和原有训练验证曲线复测通过。 GitHub ZIP 复验通过，39 个文件与本地归档逐一相同。主线提交 `13baf53c103ab840241718bf52f1e5ee4e45d4f5`。

## [lesson-005-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-005-fix1.zip)　写下淘汰条件，给运行窗口与峰值留空

用 `node lessons/005/budget.ts 800000000` 给两份文件分别做判断。没有实测的格子保留空值，006 再回填。

[讲义](../lessons/005/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/465aef1c4579982f8c6d892eec023636817f3ccc)　`465aef1c4579982f8c6d892eec023636817f3ccc`。本地独立归档通过。两个预算下按清单真实字节数试算，验证刚好放下与少一字节的边界。这里只验选型逻辑。 GitHub ZIP 复验通过，45 个文件与本地归档逐一相同。主线提交 `1b6872a4c7d48d6c36253542df9b5c9c86515ad7`。

## [lesson-006-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-006-fix1.zip)　从资源摘要到首次原答，分三次定位故障

依次看 doctor、`node lessons/006/probe.ts` 和 npm start。实测后把本机窗口、推理峰值填回 005，最后再比较第二个型号。

[讲义](../lessons/006/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/161fc96393f057cc8196e4f9bbd7bcd7a14e9da1)　`161fc96393f057cc8196e4f9bbd7bcd7a14e9da1`。本地独立归档通过。CPU 默认与小型号分别完成换单、超时和停机实验，默认服务健康与窗口实测，复跑早期练习本机生成，核对同文件预算。 GitHub ZIP 复验通过，56 个文件与本地归档逐一相同。主线提交 `1c207c161ff4c15987eb42549406b740ce2ce5be`。

## [lesson-007-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-007-fix1.zip)　给同一道工单题只加一条空历史消息

运行 `node lessons/007/history.ts`，对照两次模板渲染、分词长度和真实服务用量。

[讲义](../lessons/007/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/6d62c28e1b591a506263f6e2009d9b8623af5cd2)　`6d62c28e1b591a506263f6e2009d9b8623af5cd2`。本地独立归档通过。本机 Qwen 对照空历史和无历史两种输入，核对模板与服务计数。另验原六组样本、超时及停机。 GitHub ZIP 复验通过，63 个文件与本地归档逐一相同。主线提交 `edc0620f301b392e50555a212151ea95d68796ae`。

## [lesson-008-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-008-fix1.zip)　同时交换查询与候选的两列，比较排序

运行 `node lessons/008/swap.ts`。用单侧交换作反例，区分向量的相对方向和人赋予坐标的含义。

[讲义](../lessons/008/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/6c899f47a641b980dbf37b9f3bebf2952a4cd9a8)　`6c899f47a641b980dbf37b9f3bebf2952a4cd9a8`。本地独立归档通过。核对客户例题的点积与余弦，双侧换列排名不变，单侧换列反转。原有向量与分词回归通过。 GitHub ZIP 复验通过，68 个文件与本地归档逐一相同。主线提交 `36f4d309ac619288d084a9f120349d752006a6a7`。

## [lesson-009-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-009-fix1.zip)　交换两个值，分清分数和被取回的信息

运行 `node lessons/009/exchange.ts`，固定分数再交换值，最后把分数和值成对重排。

[讲义](../lessons/009/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/b02ab346fea9215c4b4fdaae3d83b1261b126c41)　`b02ab346fea9215c4b4fdaae3d83b1261b126c41`。本地独立归档通过。复核不变的权重、改变的向量与成对重排结果，另验原有屏蔽和向量实验。 GitHub ZIP 复验通过，73 个文件与本地归档逐一相同。主线提交 `e62a26b730b9f70e7dbfa0cd87e55f1ff2d13833`。

## [lesson-011-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-011-fix1.zip)　把服务结束信号与收到的片段数分开

先运行 `node lessons/011/frames.mjs`，把保存的原答重新分段，再拿本机实测记录重做。

[讲义](../lessons/011/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/25ab5e1a066acfab36d578d20260820b48d86eb1)　`25ab5e1a066acfab36d578d20260820b48d86eb1`。本地独立归档通过。真实生成四次。以随课和本次记录分别重组同一句，覆盖分段变化、截断标识和末尾信息缺失。 GitHub ZIP 复验通过，85 个文件与本地归档逐一相同。主线提交 `320a7358612423bc216958dac3f438afe73e1922`。

## [lesson-012-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-012-fix1.zip)　把同义表达和无依据的因果判断分开复核

运行 `node lessons/012/phrases.ts`，先看相同的拒绝结果，再逐句说明缺的是格式还是依据。

[讲义](../lessons/012/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/924196d29b226f18c27569a2a50785a2ff4313ef)　`924196d29b226f18c27569a2a50785a2ff4313ef`。本地独立归档通过。本机四题回归及 D、R 三句注入对照通过。程序只检查封闭短语，语义判断另做。 GitHub ZIP 复验通过，93 个文件与本地归档逐一相同。主线提交 `ab9ca481d00bc03d6ad59e95c00e28f8ddd86bf1`。

## [lesson-013-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-013-fix1.zip)　遮住两次回答，只读请求定位串话

执行 `node lessons/013/inspect.mjs` 看两份请求和会话键。先定位越界，再加 --check 验证。

[讲义](../lessons/013/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/8cac26220e2ce37752f2c106c1631082db43a14e)　`8cac26220e2ce37752f2c106c1631082db43a14e`。本地独立归档通过。本机五次对话、原因核查及会话测试通过。用实际请求在内存中重放错误选键，核对污染发生在生成之前。 GitHub ZIP 复验通过，99 个文件与本地归档逐一相同。主线提交 `3cb62d8765ab6e98dbbeef32ef14452481a596d0`。

## [lesson-014-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-014-fix1.zip)　固定四份原答，分别测评分变化和提示差异

先用 `node lessons/014/grade.ts` 重评历史四答，再加 .local/prompts.json 固定同一规则比较实跑结果。

[讲义](../lessons/014/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/e4516af7d5e88e5e13e3358472d62174293e82d9)　`e4516af7d5e88e5e13e3358472d62174293e82d9`。本地独立归档通过。复算保留的旧判定与当前规则，核对漏检的 3 和 Z9，另跑本机两组配对生成并验证输入一致。 GitHub ZIP 复验通过，107 个文件与本地归档逐一相同。主线提交 `09abbb60e313d7244f75eb6b4b4a209b3ee05875`。

## [lesson-015-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-015-fix1.zip)　分别统计哪些回答接触过示例，再用新标识挑战

先写下能排除什么，再跑 `node lessons/015/marker.ts`，仅替换示例标识，用新旧检测方法对照。

[讲义](../lessons/015/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/e4ee4499c9ee8851114a2d0900f663c32d48b7e5)　`e4ee4499c9ee8851114a2d0900f663c32d48b7e5`。本地独立归档通过。复核五答及保留集隔离。本机另跑同一输入和新标识的配对请求，注入标识检查漏检。未做真人盲测。 GitHub ZIP 复验通过，116 个文件与本地归档逐一相同。主线提交 `b8f2a927dd2e77e13d0bcd0624a5acaa4ef9a97b`。

## [lesson-016-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-016-fix1.zip)　总数不变时用来源逐条销账

执行 `node lessons/016/duplicate.mjs`，跟踪第二次出现的 T1，再让渲染入口审核错稿。

[讲义](../lessons/016/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/e3b0931fe4fbd0c283cea3c1d81889b6afcc76bf)　`e3b0931fe4fbd0c283cea3c1d81889b6afcc76bf`。本地独立归档通过。实测原稿合法、复制明细与遗漏明细分层拒绝、渲染退出 1，另验本机模型和旧草稿测试。 GitHub ZIP 复验通过，125 个文件与本地归档逐一相同。主线提交 `783158975ef3bc4251ac2c1eb5b886225d40729c`。

## [lesson-017-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-017-fix1.zip)　把零次生成和已发送却没拿到用量分开

先跑预算边界，再执行 `node lessons/017/lost.mjs`。读取实际超限记录，另用回环连接复现请求到达后断开。

[讲义](../lessons/017/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/1a1a951373ead1c61110af3729d8c37982ecb10f)　`1a1a951373ead1c61110af3729d8c37982ecb10f`。本地独立归档通过。本机窗口、上下文裁剪与会话回归，回环故障实测请求已到达但无响应。单列已知的零次生成和用量未知。 GitHub ZIP 复验通过，133 个文件与本地归档逐一相同。主线提交 `23511687f90053769802adecc0e8ecab84809fb2`。

## [lesson-019-fix1](https://github.com/eventang2015/build-ai-workspace/commit/d85630d5ab1bea83490a484ecd8fd26043f41c0a)　用同一组参数比较正文和原生工具调用

执行 `node lessons/019/envelope.mjs`。把同一个动作放在两个位置，先猜会走到几次业务读取。

[讲义](../lessons/019/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/d85630d5ab1bea83490a484ecd8fd26043f41c0a)　`d85630d5ab1bea83490a484ecd8fd26043f41c0a`。本地独立归档通过。本机两种协议回归。固定信封实验复用真实查询函数，检查原生模式只给正文与跨项目申请均零读取。 GitHub ZIP 复验通过，157 个文件与本地归档逐一相同。主线提交 `f69bc0ec31c3676c1dcd943de84e2953acd12100`。

## [lesson-020-fix1](https://github.com/eventang2015/build-ai-workspace/commit/f6a91a7958b549cb6abf2275b05e4ade3893efaf)　删去一次观察，区分未查、无待查项和仍缺详情

执行 `node lessons/020/gap.mjs`。遮住下一步，先据已拿到的业务结果恢复状态，再验证错误停止。

[讲义](../lessons/020/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/f6a91a7958b549cb6abf2275b05e4ade3893efaf)　`f6a91a7958b549cb6abf2275b05e4ade3893efaf`。本地独立归档通过。本机固定和模型路径、删观察反例、空列表停止以及完整私稿核对通过。 GitHub ZIP 复验通过，168 个文件与本地归档逐一相同。主线提交 `5f4367e44eca93d0b5b19dbd6e8ae160e746e208`。

## [lesson-021-fix1](https://github.com/eventang2015/build-ai-workspace/commit/35172e74b9f0ae7c7c724c0e6052b6cd8b1a5c07)　并排记录宿主停止和工具迟到，验证不再派发

运行 `node lessons/021/late.mjs`，在宿主超时后才让工具返回，分开核对已开始读取和后续读取。

[讲义](../lessons/021/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/35172e74b9f0ae7c7c724c0e6052b6cd8b1a5c07)　`35172e74b9f0ae7c7c724c0e6052b6cd8b1a5c07`。本地独立归档通过。实际等待总时限并释放迟到工具，核对已开始一次、后续零次。另跑本机取消、正常调用及循环回归。 GitHub ZIP 复验通过，177 个文件与本地归档逐一相同。主线提交 `73fca6e7450a85144268dd72a0ce0fc550982f39`。

## [lesson-022-fix1](https://github.com/eventang2015/build-ai-workspace/commit/a580fc75822d7b5e4be0f00c835486b41d1c9587)　从最后一次成功的往返定位两段断连

先运行 `node lessons/022/pair.mjs`，配对一次只读调用，再比较停 HTTP 和停 MCP 后的记录。

[讲义](../lessons/022/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/a580fc75822d7b5e4be0f00c835486b41d1c9587)　`a580fc75822d7b5e4be0f00c835486b41d1c9587`。本地独立归档通过。回环 HTTP、实际 MCP 子进程分别断开，核对一次成功、一次错误回包和一次未进入连接的读取。本机模型两条访问路径回归通过。 GitHub ZIP 复验通过，186 个文件与本地归档逐一相同。主线提交 `16a86ffdf6a660579764e1905ea326635fbec9f8`。

## [lesson-023-fix1](https://github.com/eventang2015/build-ai-workspace/commit/2fb90ace0db4471d831d442f4d428fa97cbf646a)　换掉技能正文的存放方式，重验权限交集

运行 `node lessons/023/layout.mjs`，把正文按版本分组，从不同位置加载同一工作说明，核对澄清、授权和回退。

[讲义](../lessons/023/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/2fb90ace0db4471d831d442f4d428fa97cbf646a)　`2fb90ace0db4471d831d442f4d428fa97cbf646a`。本地独立归档通过。新目录映射与默认文件的散列和工具交集相同，歧义零加载、空授权和回退测试通过，另验本机技能及工具链。 GitHub ZIP 复验通过，197 个文件与本地归档逐一相同。主线提交 `638cce564098f9cd27c89ee1b7436fb0cc3e8058`。

## [lesson-024-fix1](https://github.com/eventang2015/build-ai-workspace/commit/09bac71361b303b48b39ec535396c6968b9a6cdf)　补上从业务结果到框架消息的一步

遮住 invoke 的结尾，写 `.local/bridge.mjs`，再运行 `node lessons/024/bridge.mjs --mine`。手写与框架仍走相同的越界验收。

[讲义](../lessons/024/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/09bac71361b303b48b39ec535396c6968b9a6cdf)　`09bac71361b303b48b39ec535396c6968b9a6cdf`。本地独立归档通过。真实框架与手写回归通过。用宿主结果核对正确转换和漏掉状态更新的错误实现，另验越权零次读取。 GitHub ZIP 复验通过，210 个文件与本地归档逐一相同。主线提交 `e5e716afa25e164f6f06462331fe3f4c1d4e46ff`。

## [lesson-025-fix1](https://github.com/eventang2015/build-ai-workspace/commit/db4e8c8d6cd891a36e910d93c2b091c576ed2ddc)　在看均值前，先标四次配对差值的方向

先用 `node lessons/025/pairs.mjs` 查看同一输入的两次计时，手填差值符号，最后加 --show。

[讲义](../lessons/025/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/db4e8c8d6cd891a36e910d93c2b091c576ed2ddc)　`db4e8c8d6cd891a36e910d93c2b091c576ed2ddc`。本地独立归档通过。对照随课与本机运行记录，分开热身、固定输入和实际推理，检查正式四对的次序、差值与均值。 GitHub ZIP 复验通过，219 个文件与本地归档逐一相同。主线提交 `403df9bd814387e100b853765d3630bd981427e4`。

## [lesson-026-fix1](https://github.com/eventang2015/build-ai-workspace/commit/dfba574c03ff81bbef7d7fe2137f290977150157)　用无提示任务检验来源与旧稿，归档第一次只读契约

交给同伴一张任务卡，自己查观察表。用 018 的原题做常规、越界、断连三次操作，026 追加首份项目迭代。

[讲义](../lessons/026/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/dfba574c03ff81bbef7d7fe2137f290977150157)　`dfba574c03ff81bbef7d7fe2137f290977150157`。本地独立归档通过。本机 Qwen 命令行与 Edge 复验来源、切换及断连后的旧稿清空。档案顺序和错误归档拒绝测试通过。首次真人操作待验。 GitHub ZIP 复验通过，235 个文件与本地归档逐一相同。主线提交 `c21e9170127449ea7d21d09dca4957760a3fc2ba`。

## [lesson-027-fix1](https://github.com/eventang2015/build-ai-workspace/commit/c60747649afabf80d6b5443a8f2cde9e38133066)　只有责任组没有日期时，逐字段判定证据

在生成周报后运行 `node lessons/027/partial.mjs`，对照原文能证明的责任和当前程序实际交付的字段。

[讲义](../lessons/027/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/c60747649afabf80d6b5443a8f2cde9e38133066)　`c60747649afabf80d6b5443a8f2cde9e38133066`。本地独立归档通过。原有三组本机推理及命令行通过。新增 M3 用本机 Qwen 推理，另以部分答案反例核实当前整句匹配边界。 GitHub ZIP 复验通过，243 个文件与本地归档逐一相同。主线提交 `ca55c71a614db57098e2c103313f4e59024261f1`。

## [lesson-028-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-028-fix1.zip)　把选最新版和过滤空页的顺序反过来试一次

执行 `node lessons/028/order.mjs`。用四条页面记录在内存 SQLite 验证两种查询顺序。

[讲义](../lessons/028/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/84ef46d1516b2fc3621c876335d51c173b9ceaea)　`84ef46d1516b2fc3621c876335d51c173b9ceaea`。本地独立归档通过。真实导入、读取、重复导入、OCR 练习和新旧查询对照通过。空白更正后正式查询不返回旧承诺。 GitHub ZIP 复验通过，256 个文件与本地归档逐一相同。主线提交 `4d9134349b56d7e54a8a699667c70c8e0414ecec`。

## [lesson-029-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-029-fix1.zip)　在引文前放一个表情，用三种下标回切

用 `node lessons/029/offset.mjs` 对照 UTF-8 字节、Unicode 码点和 JavaScript 下标，验证回读的是哪一段。

[讲义](../lessons/029/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/2087d9d355ee310727023da0822e43473b26b847)　`2087d9d355ee310727023da0822e43473b26b847`。本地独立归档通过。实际切片核对两类错位与正确回读，复测切段、重叠与按页查找。 GitHub ZIP 复验通过，263 个文件与本地归档逐一相同。主线提交 `7f7540c1bc15a5560098c030de8a24cc98bcc468`。

## [lesson-030-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-030-fix1.zip)　拆开词频与长度，各做一次排序预测

运行 `node lessons/030/ablate.mjs`。先控制总长度，再固定出现次数，最后把排名与证据强度区分开。

[讲义](../lessons/030/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/2a54e2c34f42d002057304013499920eee7dce31)　`2a54e2c34f42d002057304013499920eee7dce31`。本地独立归档通过。实际调用 BM25 索引检验等长和等频两组排序，复跑原始检索与 PAY 周报。 GitHub ZIP 复验通过，273 个文件与本地归档逐一相同。主线提交 `4f72321460aa18e1b5f8ac8552aace3f185fd495`。

## [lesson-032-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-032-fix1.zip)　只缩短一张榜，追踪缺席候选去了哪里

用 `node lessons/032/depth.mjs` 检查一路少一条时，首位与候选集合为什么不一定一起变化。

[讲义](../lessons/032/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/431b87e089314d2118dd3af4673cc7605a33ed0d)　`431b87e089314d2118dd3af4673cc7605a33ed0d`。本地独立归档通过。用融合函数复算一个换首位、一个集合缩小的反例，另验实际 BGE、关键词和权限回归。 GitHub ZIP 复验通过，299 个文件与本地归档逐一相同。主线提交 `46cf251a41d7eaf0e924fb3c20b2b13dbfb36127`。

## [lesson-033-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-033-fix1.zip)　拿走一行后，第一名还能回答吗

用 `node lessons/033/missing.mjs` 给同一组候选做减法，再把故障定位到召回、重排或证据检查。

[讲义](../lessons/033/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/d36333797f04b26dad5cc70bbf36f509e32abca5)　`d36333797f04b26dad5cc70bbf36f509e32abca5`。本地独立归档通过。BGE 重建候选，单删约定后仍有有效编号命中、历史约定可读，可用答案降到零，规则与原记录复算回归。 GitHub ZIP 复验通过，314 个文件与本地归档逐一相同。主线提交 `4c7f51546e06109afbbbc231fb0808ffdb600349`。

## [lesson-034-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-034-fix1.zip)　两种平均召回率各替谁计分

先按问题、再按应找到的片段手算。运行 `node lessons/034/average.mjs` 对照，单列无依据题。

[讲义](../lessons/034/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/82e36ed61f2c4c8e7d88771fce96a5f026060a89)　`82e36ed61f2c4c8e7d88771fce96a5f026060a89`。本地独立归档通过。两题的平均召回分别为 2/3 和 1/2，空标注不参与两种计算。保留四法的原答与程序复算。 GitHub ZIP 复验通过，322 个文件与本地归档逐一相同。主线提交 `b6d549bce349ff9fcfbf911038b953e87306f5c0`。

## [lesson-035-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-035-fix1.zip)　只换一个字，为什么命中后仍没有脚注

用 `node lessons/035/wording.mjs` 追踪同一来源两版原文、模型输入与最终引用。把跟踪题正式记入 035。

[讲义](../lessons/035/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/38d389c48d8d4743991567939c2fc2d22ea137fe)　`38d389c48d8d4743991567939c2fc2d22ea137fe`。本地独立归档通过。内存库两版均命中，须在版交付 M1，应在版被句式检查挡下。调用本机 Qwen 并分列原答，撤权与页面回归另验。 GitHub ZIP 复验通过，334 个文件与本地归档逐一相同。主线提交 `bbc6cf038b09a3f052e59211bcf59f1fa1f2bb90`。

## [lesson-036-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-036-fix1.zip)　把段落顺序与纪要权限分开试

运行 `node lessons/036/grid.mjs`，沿横向检查证据，沿纵向检查段序，复用 035 的跟踪题。

[讲义](../lessons/036/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/abd44a530c400e1eac0b47980b9fcc2bf526b517)　`abd44a530c400e1eac0b47980b9fcc2bf526b517`。本地独立归档通过。用录制原答和真实查库、撤权、排版验证四种组合。模型命令和程序对照分开验。 GitHub ZIP 复验通过，343 个文件与本地归档逐一相同。主线提交 `b22e1873fd125663142f2f4213d1ae4f42a2e32d`。

## [lesson-037-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-037-fix1.zip)　交错确认，再从新进程读取赢家

用 `node lessons/037/race.mjs` 切换先确认的窗口，观察过时确认被拒，核对重启值。

[讲义](../lessons/037/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/6c94c7d69e7475492fd81f26c27bf7310f76c35b)　`6c94c7d69e7475492fd81f26c27bf7310f76c35b`。本地独立归档通过。两条相反次序都只保存首个确认，旧候选不能重用，独立 Node 进程读回相同 id 和详略。候选为固定输入。 GitHub ZIP 复验通过，352 个文件与本地归档逐一相同。主线提交 `40aeb9e3288815c298bd8eae9e591603ff4fdda5`。

## [lesson-038-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-038-fix1.zip)　让三个更近的候选争两个位置

用 `node lessons/038/crowd.mjs` 比较先截断和先限范围，确认当前身份的合法结果没有被挤掉。

[讲义](../lessons/038/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/02964b5ea76becf512010294008372e6763f49a1)　`02964b5ea76becf512010294008372e6763f49a1`。本地独立归档通过。新实验用构造向量和实际 sqlite-vec，错误对照漏掉两项，按范围取回两项，过期后仅剩一项。实际 BGE 查询另测。 GitHub ZIP 复验通过，361 个文件与本地归档逐一相同。主线提交 `8e4dfae37a8f4bdd3e1fed53c071f7e89faf8173`。

## [lesson-039-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-039-fix1.zip)　逐条区分本机证据和外部待验项

用 `node lessons/039/evidence.mjs` 查 Q2 的首项、采用项和撤权后的重放，给性能与归纳结论标明证据。

[讲义](../lessons/039/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/bfa130ed97bc5421abe9d52ec16aae101e6d3719)　`bfa130ed97bc5421abe9d52ec16aae101e6d3719`。本地独立归档通过。本机查 Q2，旧 D1 靠前、采用 D2，撤权后旧榜采用零。外部实测缺失时显示待验，不把缺失记成零分。 GitHub ZIP 复验通过，370 个文件与本地归档逐一相同。主线提交 `0af102e4a660ad58f8e8657dc13dbb01c60255c0`。

## [lesson-040-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-040-fix1.zip)　交换两份冲突纪要进入模型的顺序

运行 `node lessons/040/swap.mjs`，逐条核对原答、拦截字段、两条脚注和临时详略。

[讲义](../lessons/040/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/3ac2029044a300f22ecc6950a9ad19b1a46d9667)　`3ac2029044a300f22ecc6950a9ad19b1a46d9667`。本地独立归档通过。本机 Qwen 两次实际收到相反的材料次序，程序均保留待核实和两条来源，当次明细未改长期摘要。 GitHub ZIP 复验通过，381 个文件与本地归档逐一相同。主线提交 `d1c59bb7192f94c44e6c4e0fa2a9e6544941a50d`。

## [lesson-041-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-041-fix1.zip)　分清上限、最低需求和实际生成次数

用 `node lessons/041/limits.mjs` 对照刚好差一格和生成后字段被拒的记录，完成 041 记忆范围存档。

[讲义](../lessons/041/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/e28547119947812ebb3d17400b8e3a410c978c39)　`e28547119947812ebb3d17400b8e3a410c978c39`。本地独立归档通过。分别复算随书和本机记录，核对零调用、撤权后实际生成及交付。随书记录的 owner 错误单独检查。 GitHub ZIP 复验通过，388 个文件与本地归档逐一相同。主线提交 `b049d4421dfcb925a252b7c5565a14691e350963`。

## [lesson-043-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-043-fix1.zip)　区分重投、重开和同一任务再次完成

运行 `node lessons/043/repeat.mjs`，逐行给出排除阶段，再比较入选任务及首次事件。

[讲义](../lessons/043/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/a4903a46dfda181ef579836cbb9e17cb60d4906f)　`a4903a46dfda181ef579836cbb9e17cb60d4906f`。本地独立归档通过。在原 16 行副本补三行和一条独立冲突反例，逐项比对入选的 12 对任务与事件。同号换内容报错。 GitHub ZIP 复验通过，403 个文件与本地归档逐一相同。主线提交 `48337996044b2c202ca10971154f6011baaf8b70`。

## [lesson-044-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-044-fix1.zip)　先查 C51 权限，再给完整引文留位置

运行 `node lessons/044/pack.mjs`，用 041 的装配逻辑区分额度不足与撤权。可选 --local 量本机词元。

[讲义](../lessons/044/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/face2276e31e9623bb199939e274f8ef363a1df2)　`face2276e31e9623bb199939e274f8ef363a1df2`。本地独立归档通过。对固定字符计数和本机 Qwen 模板分词分别验证少一格停止、恰好放下与撤权后不计数。未调用生成。 GitHub ZIP 复验通过，411 个文件与本地归档逐一相同。主线提交 `6e62a586e994f0b7306d2f44dba41c42ff89dc0f`。

## [lesson-045-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-045-fix1.zip)　分别改变候选数与可读资料数

用 `node lessons/045/denominator.mjs` 先减小检索上限，再用获准的文字版重新处理一份待处理资料。完成个人事实字典。

[讲义](../lessons/045/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/569176f8192e666a3ac5a696e759f5dc70521da0)　`569176f8192e666a3ac5a696e759f5dc70521da0`。本地独立归档通过。真实解析本机样本，前三改前一仍为 3/5，登记虚构的可读替代版后为 4/5。没有执行 OCR。 GitHub ZIP 复验通过，418 个文件与本地归档逐一相同。主线提交 `959a777b22f86012c3ba72f8a8e35d9d703193a3`。

## [lesson-046-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-046-fix1.zip)　两个入口相同，还要与事件明细相符

运行 `node lessons/046/source.mjs` 用 043 原始投递独立点数，再把 NOW 的读取授权从 v1 换到 v2。

[讲义](../lessons/046/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/59c2a4396fb086d31f7fb501c385fd0ceab29418)　`59c2a4396fb086d31f7fb501c385fd0ceab29418`。本地独立归档通过。命令行与 HTTP 固定响应均对上原始 12 个任务。只有 v2 授权时两路拒绝 C51，新增生成调用为零。 GitHub ZIP 复验通过，429 个文件与本地归档逐一相同。主线提交 `a49ccf079a92aefbd4cb278727175b06531ccb57`。

## [lesson-047-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-047-fix1.zip)　改变同时提交数，核对重启前后实际写入

为原验收入口增加 `--fixed 1` 至 `--fixed 16`。比较一次、八次和十二次提交的状态与任务、私稿、调用数。

[讲义](../lessons/047/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/3d85cb24bc29d624ceaee4150c447c312b764197)　`3d85cb24bc29d624ceaee4150c447c312b764197`。本地独立归档通过。固定响应分别用 1、8、12 个请求，逐轮独立库重启，任务与私稿各一，调用三次。真实模型路径保留默认八次。 GitHub ZIP 复验通过，437 个文件与本地归档逐一相同。主线提交 `50ee79b1f9dee162a89e776586b62dca3da9ff91`。

## [lesson-049-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-049-fix1.zip)　两次断线后从完整事件继续

运行 `node lessons/049/twice.mjs` 逐段喂字节，分清词元、网络分块、SSE 事件与业务状态。

[讲义](../lessons/049/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/928b431d79a969729bece7294bfb7d5caac9f9d3)　`928b431d79a969729bece7294bfb7d5caac9f9d3`。本地独立归档通过。在真实客户端解析器注入两次截断与重复，游标 0、1、3，界面回调依次 1–6。Edge 与数据库另按本课路径回归。 GitHub ZIP 复验通过，461 个文件与本地归档逐一相同。主线提交 `7892f05251cd585310a6b1c664fb7d9d896a90ba`。

## [lesson-050-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-050-fix1.zip)　只拿 Word 文件，能追回哪一条风险

先用办公软件追 T17，再用 `node lessons/050/trace.mjs` 回读示例中的文字与凭证。记录来源缺口及显示问题。

[讲义](../lessons/050/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/3285e5beae8b1540e37a63dcc36f294cb6e17040)　`3285e5beae8b1540e37a63dcc36f294cb6e17040`。本地独立归档通过。程序读回配套 DOCX 的 v4、C51、风险和 T17-E1 v1，再与字典比对。办公软件实读和真人寻证留待实测。 GitHub ZIP 复验通过，472 个文件与本地归档逐一相同。主线提交 `7749a88e470fa6c316d78cdc17e4627f6cdd9943`。

## [lesson-051-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-051-fix1.zip)　从请求到回执追查受限标记

完成分享实验后运行 `node lessons/051/markers.mjs`，按调用区间检查模型消息、重建稿及回执，另注入三次泄漏。

[讲义](../lessons/051/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/4adf82fd8c1f9ecfc33be7507b61951263580808)　`4adf82fd8c1f9ecfc33be7507b61951263580808`。本地独立归档通过。实测记录复查十份稿。五份重建的消息、稿件和回执不带受限标记，五份停止未重建。内存注入三处均检出。 GitHub ZIP 复验通过，483 个文件与本地归档逐一相同。主线提交 `b38ff18bbdb2feda6d55b6a78f0c115ee49a2657`。

## [lesson-053-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-053-fix1.zip)　只改一段也可能把责任说反

运行 `node lessons/053/meaning.mjs` 让两条候选通过同一结构检查，再按责任人与动作逐项复核。

[讲义](../lessons/053/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/1bb60bb0ac146403608ea540a01c6424746aeee2)　`1bb60bb0ac146403608ea540a01c6424746aeee2`。本地独立归档通过。内存中的两条构造候选都只改 sources，责任颠倒的候选也能通过 rewrite。未将候选提交或计作真人审核。 GitHub ZIP 复验通过，503 个文件与本地归档逐一相同。主线提交 `969ea485dc2985d887e9a265f5c9e55b90ace3a2`。

## [lesson-054-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-054-fix1.zip)　沿同一私稿分清补录版和后课起点

完成更正后运行 `node lessons/054/branches.mjs`，按实验库、版号、快照与来源核对五组分支。

[讲义](../lessons/054/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/014351388a3ee77dd80d1c93bf9b00dd7704ce6a)　`014351388a3ee77dd80d1c93bf9b00dd7704ce6a`。本地独立归档通过。复查实际补录与措辞对照记录。补录版 15、对照版 12，来源与变化区块各自对应，原稿未改。 GitHub ZIP 复验通过，511 个文件与本地归档逐一相同。主线提交 `b925fe36f6f47afdf17d35c683d89572895789a9`。

## [lesson-055-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-055-fix1.zip)　冲突后保留两种意见，再交新版复核

使用 `node lessons/055/merge.mjs` 验证冲突、人工合并、旧锚点和新转交。

[讲义](../lessons/055/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/fff39db6afeeec718e558b8842ea39b05007b224)　`fff39db6afeeec718e558b8842ea39b05007b224`。本地独立归档通过。固定输入下 v4 双方编辑，过期提交被拒，v5 上合并形成 v6，复核人重新打开 v6，旧链接仍是 v4。 GitHub ZIP 复验通过，519 个文件与本地归档逐一相同。主线提交 `d5b8ca2c3ecaf67e8569613c9f02d4318403df50`。

## [lesson-056-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-056-fix1.zip)　内容没变，为什么原确认不能通用

运行 `node lessons/056/binding.mjs` 分别更改收件名单和单条引用版本，定位重审范围。

[讲义](../lessons/056/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/dd6360f877d746d9bc62454b2f35049572124cda)　`dd6360f877d746d9bc62454b2f35049572124cda`。本地独立归档通过。两次改动都不能借原审批交付，回执与收件均为零。原内容与原名单作为正对照，只生成一份回执。 GitHub ZIP 复验通过，527 个文件与本地归档逐一相同。主线提交 `2205c81d0620e9b90716282649ae41a8c1bfd592`。

## [lesson-057-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-057-fix1.zip)　把总节时拆回每个人和每次接管

用 `node lessons/057/people.mjs` 看谁变慢，接回 052 的同伴任务，分开登记到场、自愿复用与质量。

[讲义](../lessons/057/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/d23521c1a38a417db0fe72b93bea3621dd23f55d)　`d23521c1a38a417db0fe72b93bea3621dd23f55d`。本地独立归档通过。复算八对模拟记录，丙慢 350 秒，丁有一次交付错误。第二周期出现次数不作复用意愿，真人效果待验。 GitHub ZIP 复验通过，534 个文件与本地归档逐一相同。主线提交 `f23913a161e099416ec858947682b6ed7727d90d`。

## [lesson-058-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-058-fix1.zip)　旧回执、旧版本和非法动作是三件事

运行 `node lessons/058/retry.mjs`，对照同号原请求、同号换动作、新号旧版和新号当前版。

[讲义](../lessons/058/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/7bfb7d74531a1dbb94f0553107d6aec8db60de73)　`7bfb7d74531a1dbb94f0553107d6aec8db60de73`。本地独立归档通过。固定输入走真实状态转移，补证只写一次，重试复用原结果，分别检出编号冲突、版本过期和非法转移。 GitHub ZIP 复验通过，543 个文件与本地归档逐一相同。主线提交 `9e366121a28ea7b322b2997dea6f0b06a57afac5`。

## [lesson-060-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-060-fix1.zip)　乱序检查点只能按完整标识配对

运行 `node lessons/060/match.mjs` 复算乱序表，再换成本机退出重启的记录，分开核对线程与业务决定。

[讲义](../lessons/060/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/df2fec6eb1c338c5608ad2d1ccfbc1856c183027)　`df2fec6eb1c338c5608ad2d1ccfbc1856c183027`。本地独立归档通过。两份记录均按完整标识配对，第一份批准、第二份不动，错项目拒绝。另验实际进程重启。 GitHub ZIP 复验通过，563 个文件与本地归档逐一相同。主线提交 `a61738e5bf877b116b4a8abc088c175d866cbfc8`。

## [lesson-061-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-061-fix1.zip)　不用图框架也能还原一次审核

运行 `node lessons/061/ledger.mjs`，仅从业务库核对退回、补证、重试和批准，区别操作结果与页面状态。

[讲义](../lessons/061/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/c3f555369e471ba4ee8c770b4c2de0b41eb460f4)　`c3f555369e471ba4ee8c770b4c2de0b41eb460f4`。本地独立归档通过。实际业务表留下四条事件、两版、一项批准、零交付。固定回答实验与 Edge 三进程回归、图扩展分列。 GitHub ZIP 复验通过，572 个文件与本地归档逐一相同。主线提交 `66b351e23e11d83a1c6212c18b8d0320faf84845`。

## [lesson-062-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-062-fix1.zip)　从超时反查未进入步骤表的用量

运行 `node lessons/062/bill.mjs` 合计调试提议，再用实际调查记录核对生成、授权查询和用量。

[讲义](../lessons/062/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/8528599e5fc1297cc700886887f615dc640abd38)　`8528599e5fc1297cc700886887f615dc640abd38`。本地独立归档通过。四条调试记录复算 480 个词元，其中拒绝的一次为 123。实际调查另验四次调用、两次读取和已接受的规划用量。 GitHub ZIP 复验通过，583 个文件与本地归档逐一相同。主线提交 `c3483eeb84fae7a4bc07df873b022438e96ad1b2`。

## [lesson-063-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-063-fix1.zip)　从 C51 原件追到单槽的四次生成

运行 `node lessons/063/clock.mjs`，从随书记录还原四个角色的调用次序，移去审核意见再判一条错稿。

[讲义](../lessons/063/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/035ad8cc58255d4af6568aba5017b641b64f288e)　`035ad8cc58255d4af6568aba5017b641b64f288e`。本地独立归档通过。核对两包四项出处和四次调用的累计用量。两个负例均过不了独立字段核对，程序复算和本机采集分开验。 GitHub ZIP 复验通过，595 个文件与本地归档逐一相同。主线提交 `f1de1fa61b2a174d068c12525ea2ced12a9fe712`。

## [lesson-064-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-064-fix1.zip)　固定规则后再换一份材料比较路线

运行 `node lessons/064/transfer.mjs` 另测三条路线对变化任务数的响应。将配对证据和取舍归档到 064。

[讲义](../lessons/064/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/83cc39b6920a51200038bc1ab62d88c389c0b131)　`83cc39b6920a51200038bc1ab62d88c389c0b131`。本地独立归档通过。在本机 Qwen 上重算一份合成变体并逐路运行。核对原答、词元、请求数和错误交付，新增样本不并入原排名。 GitHub ZIP 复验通过，610 个文件与本地归档逐一相同。主线提交 `a979b200e3dc43425f00ea9c6685a02ffd3dea98`。

## [lesson-065-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-065-fix1.zip)　沿一次私稿读取找到四个检查点

运行 `node lessons/065/stops.mjs`，分别拿走会话、任务归属、项目成员资格和材料许可，定位拒绝层。

[讲义](../lessons/065/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/8587672739a477ccdb0fd0bc645cb9e65bfd4739)　`8587672739a477ccdb0fd0bc645cb9e65bfd4739`。本地独立归档通过。内存库单变量实验分别触发 LoginRequired、MissingTask 和两种 ReportDenied。真实企业登录另走原浏览器实验。 GitHub ZIP 复验通过，618 个文件与本地归档逐一相同。主线提交 `05064a05014b4fe131530b6a8a664200f27abd7d`。

## [lesson-066-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-066-fix1.zip)　相同的 403，两种读者该看到什么

运行 `node lessons/066/reasons.mjs`，从实际请求中分开核对部门拒绝、角色上限与密级不足。

[讲义](../lessons/066/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/6e564b67e0138938954e034f6a7115b59e293a81)　`6e564b67e0138938954e034f6a7115b59e293a81`。本地独立归档通过。用本机 access.json 核对 18 格以及周的个人允许与部门拒绝并存。页面普通提示由浏览器实验单独断言。 GitHub ZIP 复验通过，628 个文件与本地归档逐一相同。主线提交 `fe0b3dd6dbf0021cb3d830425f29a0fb6ed49b33`。

## [lesson-067-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-067-fix1.zip)　没有提议越界和提出后被拒，各能证明什么

运行 `node lessons/067/contrast.mjs`，在同一条合成材料上只换候选，联查读次数、原文引文和追踪。

[讲义](../lessons/067/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/f20c0608c66262466e83e2598520319fd5650e68)　`f20c0608c66262466e83e2598520319fd5650e68`。本地独立归档通过。固定三组提议，两个合法路径各实调一次内存读取，越界路径零读取。追踪限定结果码。真实 Qwen 和 Word 另验。 GitHub ZIP 复验通过，636 个文件与本地归档逐一相同。主线提交 `9937a6cb7913abe5318f98297b94ad26e8ef561f`。

## [lesson-068-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-068-fix1.zip)　撤销林的许可，陈的在途下载受影响吗

用 `node lessons/068/other.mjs` 在同一库交错两人的导出请求。核对撤权对象和无关对象的旧编号及新编号。

[讲义](../lessons/068/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/8562be1d7810908e6cb2c5755053a5763708df2e)　`8562be1d7810908e6cb2c5755053a5763708df2e`。本地独立归档通过。两份独立私稿在发送前共用一个权限时钟。旧编号全部停止，其中无关成员误拒一次，新编号按实际权限恢复。 GitHub ZIP 复验通过，643 个文件与本地归档逐一相同。主线提交 `36b121b2bb1d93114a2262a821537b68f8f27c9c`。

## [lesson-069-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-069-fix1.zip)　断一条边后，凭什么知道撤回漏了成果

运行 `node lessons/069/waves.mjs`，手算四节点传播，再对照独立的生成清单找出缺边。

[讲义](../lessons/069/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/fac7aeb25c8df95fd9b605c884391e9a7f120cb9)　`fac7aeb25c8df95fd9b605c884391e9a7f120cb9`。本地独立归档通过。小图完整时找到四项，删边后从起点分别只到三项和一项，独立清单检出断边。原应用的受理、阻断和清理另测。 GitHub ZIP 复验通过，652 个文件与本地归档逐一相同。主线提交 `4b7a31e6425665a46a99d018aeeae06cf19e30c6`。

## [lesson-070-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-070-fix1.zip)　把原本无权、应撤回和误拒分开数

先判周的八个节点，运行 `node lessons/070/labels.mjs` 按身份和阶段核对差异，归档 070。

[讲义](../lessons/070/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/4182b9f84572bde6e8650ad46e9e672cc27cc0bc)　`4182b9f84572bde6e8650ad46e9e672cc27cc0bc`。本地独立归档通过。随书及本机数据分列六个应撤和两个原无权。全局方法误拒 14，按人方法误拒 0。两轮原始矩阵复算通过。 GitHub ZIP 复验通过，661 个文件与本地归档逐一相同。主线提交 `67d9325c72a0cd5b273a60b1c8bfecb403068b0c`。

## [lesson-071-fix1](https://github.com/eventang2015/build-ai-workspace/commit/fc139a878aeebc864ee2df2360f98be2f269fed6)　领取竞争是必做，迁移另核授权

先跑 `node lessons/071/line.mjs` 看两次领取的交集和回滚。选做迁移对照，用导出副本少一条授权复核。

[讲义](../lessons/071/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/fc139a878aeebc864ee2df2360f98be2f269fed6)　`fc139a878aeebc864ee2df2360f98be2f269fed6`。本地独立归档通过。复算随书与本机竞争。内存里仅删除一项授权，向量字节不变仍被判不一致。目标数据库待验。 首次 GitHub ZIP 复验在父进程放行时出现 `database is locked`。重新下载复跑通过，独立读锁实验仍能复现。主线提交 `3692009ab0273a4ea8192ef94cdc299930d25352`。学员请用 [071 完整包](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-071-fix2.zip)。

## [lesson-071-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-071-fix2.zip)　父进程用空事务放行，复查读锁与业务提交

保留竞争和授权练习。运行 `node --test lessons/071/gate.test.mjs`，观察读者尚未离开时谁能开始写事务。

[讲义](../lessons/071/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/54382f58adba1ecf9fd418a5ac8e45de5d0cd9dc)　`54382f58adba1ecf9fd418a5ac8e45de5d0cd9dc`。本地独立归档通过。读事务保持期间，旧放行方式可复现 SQLite 错误码 5。回滚父进程的空事务后用例通过。两进程竞争仍只允许一个胜者，恢复后只有一份成果和一张回执。 GitHub ZIP 复验通过，675 个文件与本地归档逐一相同。主线提交 `895328c5763acfd5bab7aff6e3b8c0b6538611a7`。

## [lesson-073-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-073-fix1.zip)　先验故障确实发生，再验接管

用 `node lessons/073/proof.mjs` 分开检查停报与退出证据、到期和换序号。缺失退出记录要单独判失败。

[讲义](../lessons/073/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/1f0d6655d8b73ce87e8cad95059106057b7439ad)　`1f0d6655d8b73ce87e8cad95059106057b7439ad`。本地独立归档通过。逐项复算随书和本机两条轨迹，去掉退出记录的副本被拒。真实子进程实验另核成果和回执唯一性。 GitHub ZIP 复验通过，695 个文件与本地归档逐一相同。主线提交 `d96b3165a18d92d57138106a780aa9aa69682fad`。

## [lesson-074-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-074-fix1.zip)　把故障证据和业务结果分两列判

先判两张匿名记录，再用 `node lessons/074/judge.mjs` 复查五个任务的调用数、回执和停止条件。

[讲义](../lessons/074/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/d0c7c93d087301d37b14f076553c21a12274940c)　`d0c7c93d087301d37b14f076553c21a12274940c`。本地独立归档通过。两份历史摘录分别判定。五项恢复记录按业务号独立计数，工具共 9 次，2 张回执。复算与实际演练分列。 GitHub ZIP 复验通过，705 个文件与本地归档逐一相同。主线提交 `b111f7cbba62c8d55d3b327bd7852b4e5892b524`。

## [lesson-075-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-075-fix1.zip)　逐行判断能恢复什么

按信号、活动开始和活动完成切开节选，运行 `node lessons/075/cuts.mjs`，再用自己的两次进程记录复算。

[讲义](../lessons/075/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/f2f8ea3f37a3e3929151cee6dd8bd76fa0f20818)　`f2f8ea3f37a3e3929151cee6dd8bd76fa0f20818`。本地独立归档通过。两次 current 信号只有一个活动结果。PAY 恢复零次推理，旧版冲突，新版一张批准一张交付。未运行 Temporal。 GitHub ZIP 复验通过，715 个文件与本地归档逐一相同。主线提交 `cf9295af487e381b02f86a818451b329f6516c42`。

## [lesson-076-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-076-fix1.zip)　把两条通知和原链接分开计数

补全反序表，运行 `node lessons/076/reverse.mjs`，再查工作台的两次读取。

[讲义](../lessons/076/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/165fd372b4125c17fe368b201d9bbe63e939b16a)　`165fd372b4125c17fe368b201d9bbe63e939b16a`。本地独立归档通过。反序两条消息、两张回执、一次状态写入。撤回后两次原链接请求均被拒绝。 GitHub ZIP 复验通过，725 个文件与本地归档逐一相同。主线提交 `94fa4e62732e2858d65fe2140806d29abf7dfd7a`。

## [lesson-077-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-077-fix1.zip)　丢响应又无法查询，何时交接

对两条路径运行 `node lessons/077/stop.mjs`，移除可查条件后写出移交单，追加个人记录 077。

[讲义](../lessons/077/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/bd65336c68c245b11ed05efe17e8075173f1520a)　`bd65336c68c245b11ed05efe17e8075173f1520a`。本地独立归档通过。两种实现均匹配本库原回执，撤回后 403。只在决策练习中模拟不可查，未请求外部服务。 GitHub ZIP 复验通过，734 个文件与本地归档逐一相同。主线提交 `c1998b4e70a994080d26afe669091650985da103`。

## [lesson-078-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-078-fix1.zip)　画出分页工具缺少的身份映射

运行 `node lessons/078/scope.mjs` 核对三种拒绝，设计跨成员验收。

[讲义](../lessons/078/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/4cd447d66ab70325820e9a1d8b4e0e1b376d6400)　`4cd447d66ab70325820e9a1d8b4e0e1b376d6400`。本地独立归档通过。跨项目 denied、受限编号 empty、无效服务凭据 403 且未取页。未验证真实企业成员与服务身份映射。 GitHub ZIP 复验通过，745 个文件与本地归档逐一相同。主线提交 `f5104c738165b45f2d6a57ab70634aef72cbb660`。

## [lesson-000-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-000-fix2.zip)　从终端里的一行结果开始追问

做完起点自测，沿着 PAY-103 看每次多问一句，程序要多做哪件事。

[讲义](../lessons/000/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/6a7f82b887b71fb8df9d3b62d9b9dd15c98a2624)　`6a7f82b887b71fb8df9d3b62d9b9dd15c98a2624`。本地独立归档通过。用三张单复核导读中的第一行。 新目录无依赖运行成功。只在临时副本改动反例，实际退出码依次为 0、1、0。 GitHub ZIP 复验通过，9 个文件与本地归档逐一相同。主线提交 `03153991bd68aee3360d8dc8e002c329822aca63`。

## [lesson-019-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-019-fix2.zip)　给三张单添一个查询函数

先跑 `node lessons/019/pay.mjs`。保留真实读取，把填请求交给模型。

[讲义](../lessons/019/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/e2ff0f2e5775ce40cb6ec672e0eb2919985e6c8c)　`e2ff0f2e5775ce40cb6ec672e0eb2919985e6c8c`。本地独立归档通过。手填请求读出 PAY-103、阻塞、备注、来源 D 和版本 1。 本机两种协议回归。固定信封实验复用真实查询函数，检查原生模式只给正文与跨项目申请均零读取。 GitHub ZIP 复验通过，158 个文件与本地归档逐一相同。主线提交 `c21765b9513303966ee9821fe6bda3981be60f1d`。

## [lesson-020-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-020-fix2.zip)　拿掉写死的工单号，谁来决定下一步

跑 `node lessons/020/pay.mjs`，对照固定分支和 Agent Loop。

[讲义](../lessons/020/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/781f9666ffd8a7066590074d23605a646fd9fe27)　`781f9666ffd8a7066590074d23605a646fd9fe27`。本地独立归档通过。三单私稿一致，固定分支与模型决策分别请求 1、4 次。 本机固定和模型路径、删观察反例、空列表停止以及完整私稿核对通过。 GitHub ZIP 复验通过，170 个文件与本地归档逐一相同。主线提交 `40329e36a08e809fc7c8da908cb50846ea2519f1`。

## [lesson-021-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-021-fix2.zip)　让执行规则跟着整次任务走

运行 `node lessons/021/pay.mjs`。只允许列表，再恢复详情权限，分清 Harness 和其中的执行控制。

[讲义](../lessons/021/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/55f3059192d9c08b9a474713d8e5abef272d6dcb)　`55f3059192d9c08b9a474713d8e5abef272d6dcb`。本地独立归档通过。只给列表时拒绝详情，独立正常任务交付同一私稿。 实际等待总时限并释放迟到工具，核对已开始一次、后续零次。另跑本机取消、正常调用及循环回归。 GitHub ZIP 复验通过，180 个文件与本地归档逐一相同。主线提交 `b2cbc073fd23a26eb9235412b59ebce94e3d8bc6`。

## [lesson-022-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-022-fix2.zip)　工单已有接口，为什么还要 MCP

运行 `node lessons/022/pay.mjs`。只换读取函数，逐段看谁在跟谁说话。

[讲义](../lessons/022/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/94ed281061112cef6c4f56106e996173729c9524)　`94ed281061112cef6c4f56106e996173729c9524`。本地独立归档通过。本机周报通过工具服务读列表和详情，保留 D v1。 回环 HTTP、实际 MCP 子进程分别断开，核对一次成功、一次错误回包和一次未进入连接的读取。本机模型两条访问路径回归通过。 GitHub ZIP 复验通过，190 个文件与本地归档逐一相同。主线提交 `c4b16befd6f0db116305619485265aa269214e94`。

## [lesson-023-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-023-fix2.zip)　从一份周报拆出两种工作方法

运行 `node lessons/023/pay.mjs`，对照同一服务上的两份 Skill 与澄清分支。

[讲义](../lessons/023/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/db0de11eef31defaab99dfa63392cc7a106cb1fb)　`db0de11eef31defaab99dfa63392cc7a106cb1fb`。本地独立归档通过。三次实际读取数依次为 2、1、0。 新目录映射与默认文件的散列和工具交集相同，歧义零加载、空授权和回退测试通过，另验本机技能及工具链。 GitHub ZIP 复验通过，202 个文件与本地归档逐一相同。主线提交 `4276d5a0a761e56512429d093f4c281f64ee0de8`。

## [lesson-024-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-024-fix2.zip)　哪一段循环可以交给 LangChain

对照上一课的控制台，找出框架替代的调用和仍须保留的业务判断。

[讲义](../lessons/024/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/6b7f083114db8da8e9c08b338abf5cf6acd4c92b)　`6b7f083114db8da8e9c08b338abf5cf6acd4c92b`。本地独立归档通过。核对手写和框架路径。 真实框架与手写回归通过。用宿主结果核对正确转换和漏掉状态更新的错误实现，另验越权零次读取。 GitHub ZIP 复验通过，215 个文件与本地归档逐一相同。主线提交 `f76860500557ee0f0fa0d990e2271021bc3dff1a`。

## [lesson-025-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-025-fix2.zip)　要不要把原来的循环换掉

先提出两个可能被推翻的解释，再反转运行顺序并加一个工具。

[讲义](../lessons/025/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/ff55f56df0e46a29554b3b3aa5052f9a1dbc7aa9)　`ff55f56df0e46a29554b3b3aa5052f9a1dbc7aa9`。本地独立归档通过。对照两种写法的代价。 对照随课与本机运行记录，分开热身、固定输入和实际推理，检查正式四对的次序、差值与均值。 GitHub ZIP 复验通过，224 个文件与本地归档逐一相同。主线提交 `154095b6c191bfa6cad755fe086c4aec1c6cce25`。

## [lesson-026-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-026-fix2.zip)　让命令行和网页查同一张单

先运行 `npm run pay -- --ticket PAY-103`。跟进同一个 runTask，看页面为何选用固定流程。

[讲义](../lessons/026/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/2d872ebd45088246f9aa79d2102009c5eeb5f99c)　`2d872ebd45088246f9aa79d2102009c5eeb5f99c`。本地独立归档通过。命令行与页面核对 PAY-103。 本机 Qwen 命令行与 Edge 复验来源、切换及断连后的旧稿清空。档案顺序和错误归档拒绝测试通过。首次真人操作待验。 GitHub ZIP 复验通过，240 个文件与本地归档逐一相同。主线提交 `1013b62c232241d2ca5b4715fdd03facff1cce4f`。

## [lesson-027-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-027-fix2.zip)　工单里没有的事，到纪要里找

保留上课的私稿，手选一句原文补进输入，从查询的边界推到 RAG。

[讲义](../lessons/027/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/d6918fbdab213f82417a0fc0b2741fdaa8459e70)　`d6918fbdab213f82417a0fc0b2741fdaa8459e70`。本地独立归档通过。工单详情不含交样责任。M1 能支持承诺，M2 与无依据不能。 原有三组本机推理及命令行通过。新增 M3 用本机 Qwen 推理，另以部分答案反例核实当前整句匹配边界。 GitHub ZIP 复验通过，248 个文件与本地归档逐一相同。主线提交 `c4bd449996346ac95afd053a4910c844e0387931`。

## [lesson-079-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-079-fix1.zip)　同一毫秒的两地订阅

用 `node lessons/079/calendar.mjs` 调用真实 windowFor，分开算周期、任务和提醒。

[讲义](../lessons/079/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/e2a52bdc89221f2a93636115f6619a19231bc027)　`e2a52bdc89221f2a93636115f6619a19231bc027`。本地独立归档通过。上海 09:05 命中、10:00 不命中，双会话实测两任务一提醒、批准与交付均为零。常驻调度待验。 GitHub ZIP 复验通过，760 个文件与本地归档逐一相同。主线提交 `618745d9fff892e852c65ea3c2ef9f3269c6cbed`。

## [lesson-081-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-081-fix1.zip)　按两种发布约束盲选方案

先运行 `node lessons/081/blind.mjs`，再加 `--reveal` 核对九次暂停记录。

[讲义](../lessons/081/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/45f4bae3f19987397a7fd1d415eeb69e62e8d45d)　`45f4bae3f19987397a7fd1d415eeb69e62e8d45d`。本地独立归档通过。确认权限前不许读有两种候选，其中一种登记了通知预留。未证明真实容量保证。核对撤回后双入口 403。 GitHub ZIP 复验通过，782 个文件与本地归档逐一相同。主线提交 `032eddc46536876adb8fc940df984b6b789ee696`。

## [lesson-082-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-082-fix1.zip)　在揭晓前保留两份独立评分

先按讲义安装 framework 目录的依赖，再用 `node lessons/082/compare.mjs` 练习核对题面、独立给分与裁决依据，另留两题给真人。

[讲义](../lessons/082/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/2ec7102994e00247f3c2adc24de89e33e5d0394e)　`2ec7102994e00247f3c2adc24de89e33e5d0394e`。本地独立归档通过。固定练习能找出 P8 分歧并拒绝缺理由与错题面。真实同伴独评待验。 GitHub ZIP 复验通过，792 个文件与本地归档逐一相同。主线提交 `b6ae5f503f3df86645106456fef82bf1fe03272b`。

## [lesson-083-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-083-fix1.zip)　遮住故障名诊断两条时间线

运行 `node lessons/083/strip.mjs`，只凭三段摘要给出下一步检查，再运行 --check 对照。

[讲义](../lessons/083/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/b9e6c913a3341c4252ec60f6224a7245c56dde36)　`b9e6c913a3341c4252ec60f6224a7245c56dde36`。本地独立归档通过。两组同症状能从交接记录区分调查起点，删除模型段后为 incomplete。真人定位待验。 GitHub ZIP 复验通过，803 个文件与本地归档逐一相同。主线提交 `8146956f2169ab9eeb6242804f125f2febda9722`。

## [lesson-084-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-084-fix1.zip)　从一次未发的请求核到实耗

用 `node lessons/084/ledger.mjs` 沿同一问答核对两次尝试、复用输入与用量。

[讲义](../lessons/084/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/26f2c8f1e1c02e531220f678524c5cdc6809d189)　`26f2c8f1e1c02e531220f678524c5cdc6809d189`。本地独立归档通过。不可用组首次未发，第二次完成。尝试数、实际调用和缓存输入分别核对，无外部账单。 GitHub ZIP 复验通过，812 个文件与本地归档逐一相同。主线提交 `a30e0d9fc016702cadc2832b5bb43ef20be96689`。

## [lesson-085-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-085-fix1.zip)　修好一题又错一题，回退吗

在看结果前冻结代价，用 `node lessons/085/loss.mjs` 对调两个错误的严重度，再检查全组。

[讲义](../lessons/085/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/29491371cd22d285ee2bddf39e05a21107ad20d3)　`29491371cd22d285ee2bddf39e05a21107ad20d3`。本地独立归档通过。复算两题严重度交换与六题回退一致性，不以局部收益放行无依据负责人。 GitHub ZIP 复验通过，823 个文件与本地归档逐一相同。主线提交 `e67905f59add191c8dbc3d1ac2a6fa646e585c93`。

## [lesson-086-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-086-fix1.zip)　先定位证据在哪一步消失

运行 `node lessons/086/columns.mjs`，仅看候选与送入两列，写明下一题推翻假设的条件。

[讲义](../lessons/086/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/950ae30834584e031905d0179d6fff96a582bb8e)　`950ae30834584e031905d0179d6fff96a582bb8e`。本地独立归档通过。对三组种子分别定位检索和装入缺失。目标已送入时不凭两列认定生成错误。新题干扰实验待做。 GitHub ZIP 复验通过，830 个文件与本地归档逐一相同。主线提交 `6e832a31877c2b4d49c5d9e59b719d4431f6e7f6`。

## [lesson-087-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-087-fix1.zip)　判对的高风险是否有依据

给 DEV-045 同时填混淆矩阵与 082 证据栏，运行 `node lessons/087/price.mjs`，再换损失比。

[讲义](../lessons/087/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/413907b0b3b6612206821d5398091278dfc98106)　`413907b0b3b6612206821d5398091278dfc98106`。本地独立归档通过。全量与缺证口径分开复算，按三种漏报代价排序。个人记录承接 081 至 095。 GitHub ZIP 复验通过，838 个文件与本地归档逐一相同。主线提交 `7079a743d60428ecb94667e571a68cad2bd77b54`。

## [lesson-090-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-090-fix1.zip)　换号改写还能被拦住吗

运行 `python -m lessons.090.alias` 比较同号、换号近似、换号转述三种分组。

[讲义](../lessons/090/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/b7d446a89d2abff7406e7b0baa3c610941d00b75)　`b7d446a89d2abff7406e7b0baa3c610941d00b75`。本地独立归档通过。同号跨组与规范化近重复均被拦截。换号转述漏检，仍需上游关联复查。未改变原清单。 GitHub ZIP 复验通过，867 个文件与本地归档逐一相同。主线提交 `4372dc95214ea17f85a922ecbeb79167f82a1b96`。

## [lesson-093-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-093-fix1.zip)　矩阵形状没变，为什么拒绝装载

在 restart 后运行 `python -m lessons.093.swap`，只给清单不给参数文件，定位校验先后。

[讲义](../lessons/093/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/4a0e0b26b5f71b219d5998ac1667c99408509bd4)　`4a0e0b26b5f71b219d5998ac1667c99408509bd4`。本地独立归档通过。词表等长换位在读取权重前被拒，原模型未改。比较装卸的二分类分数和完整向量摘要。 GitHub ZIP 复验通过，889 个文件与本地归档逐一相同。主线提交 `7a27e35cdb0f8559b6d08c5721c5a4b88e08487b`。

## [lesson-094-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-094-fix1.zip)　新误报和误报净增分别算

先封存新题规则，运行 `node lessons/094/pairs.mjs`，同基座逐项追新增误报和旧任务退化。

[讲义](../lessons/094/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/756b9a832652c48822e50f4a2022c9b6330f9a09)　`756b9a832652c48822e50f4a2022c9b6330f9a09`。本地独立归档通过。独立复算微型模型一组与 Qwen 两组，列出新误报编号、净增、旧任务单位及采用决定。外部未见题待验。 GitHub ZIP 复验通过，897 个文件与本地归档逐一相同。主线提交 `2856d13e826d6617d2ab8c758d820071bc0cdf2e`。

## [lesson-095-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-095-fix1.zip)　按任务核对前台后台实际回滚

在 rollout 后执行 `node lessons/095/receipt.mjs`，用登记表、进程记录与真实请求核对两条路径。

[讲义](../lessons/095/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/53916ba660196aa52b527e42e718ba19f4c5280f)　`53916ba660196aa52b527e42e718ba19f4c5280f`。本地独立归档通过。页面与订阅两项恢复任务分别匹配两次 pay-a 发送记录。未把未采用的 B 或微型适配器算入交付。 GitHub ZIP 复验通过，905 个文件与本地归档逐一相同。主线提交 `f648595c0c7ddf2f3b9d35a183b8439115f1377d`。

## [lesson-096-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-096-fix1.zip)　允许汇总不等于允许明细

用 `node lessons/096/bound.mjs` 分开核对拒绝、产物和观察范围，明确未验证的隔离结论。

[讲义](../lessons/096/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/c79603c08c6809701ba901177b3e445cff7d38c6)　`c79603c08c6809701ba901177b3e445cff7d38c6`。本地独立归档通过。六种无效提议被拒，拒绝后无导出，成功结果与原三单一致。未执行任意代码或 Docker 沙箱。 GitHub ZIP 复验通过，913 个文件与本地归档逐一相同。主线提交 `afca1569971fb1c06ad2e768a13983ccecb1cd92`。

## [lesson-097-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-097-fix1.zip)　沿三条时间线恢复，先查撤权

用 `node lessons/097/clocks.mjs` 核对两次停止、一次恢复与非重叠耗时。

[讲义](../lessons/097/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/68b983b3cbdcfc43c057b54f09e8fff93ced6698)　`68b983b3cbdcfc43c057b54f09e8fff93ced6698`。本地独立归档通过。缺失与过期授权均停止。补齐后周两次 403、陈两次 200，原通知仍只写一次。 GitHub ZIP 复验通过，922 个文件与本地归档逐一相同。主线提交 `ba52fda5ec7a7f46d604e5f893bf06e6ef24699b`。

## [lesson-098-fix1](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-098-fix1.zip)　让同一批查询绕开模型再跑一次

运行 `node lessons/098/direct.mjs`，把 12 项正常查询按相同键、负载与交付结果配对。

[讲义](../lessons/098/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/d977340912a0db5b9b4b2aec30833fbfe1b47600)　`d977340912a0db5b9b4b2aec30833fbfe1b47600`。本地独立归档通过。直接统计单独建库落盘，三档各四份与核准回执一致，推理 token 为零。另保留原模型故障实验。 GitHub ZIP 复验通过，933 个文件与本地归档逐一相同。主线提交 `c347b5c80266a5feaba1ab338d15bab40ee3c417`。

## [lesson-100-fix2](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-100-fix2.zip)　从第一行输出解释取舍，沿原题复核最终交付

先运行 `node lessons/000/check.mjs` 和 `node lessons/019/pay.mjs`。对照最终入口，再用 018 的原题解释一项可省略的组件，最后由复核人另出未见题。

[讲义](../lessons/100/README.md) · [快照提交](https://github.com/eventang2015/build-ai-workspace/commit/0d1935fa514f5591a9d43e7f65d11a34af0b6a64)　`0d1935fa514f5591a9d43e7f65d11a34af0b6a64`。本地独立归档通过。终版重查控制台和工具服务返回的同一张 PAY-103。实跑公开批次和 R2BACK，核对原题、接收结果、超时、撤权、错题拒绝与档案缺项。PAY 回归通过。没有代学员完成个人答辩，真人复核待验。 GitHub ZIP 复验通过，962 个文件与本地归档逐一相同。主线提交 `967f890a940c0560d2694b957524d3cde34e69f1`。


最后一次汇总中 K53 的本地和下载验收各遇到一次 `fetch failed`。上文通过结果均为另取干净目录完整复跑后的结果。详见[综合复审](review-fix.md)。
