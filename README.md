# 从零构建企业级 AI 产品

**[按课号下载完整 ZIP](#选课与下载)**　每课选一个包即可。包内有该课的讲义、源码、样本和测试，解压后先看根目录 README。无需下载旧版、合并补丁或对比文件。

这套课写给有编程经验、第一次做 AI 产品的开发者。用 16 篇、100 节正课，把三张工单上的命令行脚本做成能核对证据、审核和撤回周报的 PAY 工作台。默认用本机 CPU、Qwen、SQLite 和 sqlite-vec，无需独显或付费 API。

**下方的启动命令适用于最终课 · [100 独立产品交付与现场答辩](lessons/100/README.md)**

用三批虚构单据复核设备交接，修改事实、制造超时、核对重试并撤权。工具与示例可独立运行。学员的自选作品和现场答辩单独验收。

[修订后综合复审](docs/review-fix.md) · [逐课练习与复核证据](docs/revision-index.md) · [个人项目从 018 到 100](docs/portfolio.md)

第一次来请先读 [000 导读](lessons/000/README.md)。单课实验请用下方下载表中的同一行讲义和源码。需要复查结果时可查看[更新记录](docs/revisions.md)和[初版的十二次阶段检查](docs/review.md)。

本课示例使用 [Node 24](lessons/001/README.md#install)。从新目录执行。先按 [006](lessons/006/README.md) 准备 CPU 运行器和 Qwen 或导入已校验缓存。离线使用时保留回环，18081 端口留给本次脚本。

```sh
npm ci
node lessons/000/check.mjs
node lessons/100/check.ts
node --test test/defense.test.ts
npm run models:prepare
node qa/defense.mjs
node lessons/100/check.ts lessons/100/sample.json .local/defense.json
node qa/defense.mjs --alternate
node lessons/100/check.ts lessons/100/alternate.json .local/alternate.json
node qa/defense.mjs lessons/100/zero.json
npm test
```

预期三次 DEFENSE PASS。遇到旧单 409 和接收端提交后的 TimeoutError，按原编号查询应只有一行。读写撤权后均应为 403。超时发生在写入前或查不到回执时不能算通过。换自己的匿名输入与复核条件见[现场任务卡](lessons/100/defense.md)。

[PAY 五段周报](lessons/099/README.md)单独验收。准备好 [031 本地编码资源](lessons/031/README.md) 和 Edge 后运行以下命令。

```sh
npm ci --prefix workbench --registry=https://registry.npmjs.org --ignore-scripts
npm ci --prefix encoder --ignore-scripts
npm ci --prefix qa --ignore-scripts
npm run encoder:prepare
node qa/graduate.mjs
node qa/recovery.mjs
node qa/access.mjs
node qa/product.mjs
npm run workspace
```

`qa/recovery.mjs` 最后会故意制造一次数据库锁冲突。看到 `database is locked` 后还须核对 `REFRESH PASS 503 200 5,2,2` 和 `RECOVERY PASS`。其他步骤的锁冲突应单独排查。

在终端查看本次教学账号与口令，不要转发。按 Ctrl+C 停止本次工作台。完成示例仍需由另一人独立验收你的产品。

## 从哪里开始

第一次学习先读 [000 导读](lessons/000/README.md)，然后按顺序跟做。想先了解产品，可依次体验 001 的命令行、026 的只读助手、052 的团队试用和 099 的完整交付。每次用该课的完整 ZIP。不要对照旧讲义运行最新版命令。

| 篇 | 入口与终点 | 你要亲手验证的变化 |
|---:|---|---|
| 01 | [001](lessons/001/README.md)–[006](lessons/006/README.md) | 从三张工单到本机 Qwen，区分规则、预测与生成 |
| 02 | [007](lessons/007/README.md)–[012](lessons/012/README.md) | 拆开分词、向量、注意力与逐步生成 |
| 03 | [013](lessons/013/README.md)–[018](lessons/018/README.md) | 复算原答、预算与拦截，启动自己的产品 |
| 04 | [019](lessons/019/README.md)–[026](lessons/026/README.md) | 先手写工具循环，再对照框架，从浏览器查到同一张教学工单 |
| 05 | [027](lessons/027/README.md)–[035](lessons/035/README.md) | 找回能支持结论的原句，评估检索与重排 |
| 06 | [036](lessons/036/README.md)–[041](lessons/041/README.md) | 检查写入、撤销与遗忘后实际送给模型的内容 |
| 07 | [042](lessons/042/README.md)–[045](lessons/045/README.md) | 重算首次完成、证据快照和覆盖率 |
| 08 | [046](lessons/046/README.md)–[052](lessons/052/README.md) | 在工作台选资料、生成、导出 Word 并交给六个人 |
| 09 | [053](lessons/053/README.md)–[057](lessons/057/README.md) | 局部修改保留人工文字，冲突时重新复核 |
| 10 | [058](lessons/058/README.md)–[064](lessons/064/README.md) | 恢复调查与审批，对照固定流程、单 Agent 和多 Agent |
| 11 | [065](lessons/065/README.md)–[070](lessons/070/README.md) | 用不同账号检查撤权、旧链接与派生内容 |
| 12 | [071](lessons/071/README.md)–[077](lessons/077/README.md) | 让执行者停止、接管与重投，检查重复副作用 |
| 13 | [078](lessons/078/README.md)–[081](lessons/081/README.md) | 订阅、审批后创建工单、发布与撤回 |
| 14 | [082](lessons/082/README.md)–[087](lessons/087/README.md) | 从错误追到证据和模型配置，复算少数类漏报 |
| 15 | [088](lessons/088/README.md)–[095](lessons/095/README.md) | 在独立 CPU 环境训练小模型，评估、装卸与回滚 |
| 16 | [096](lessons/096/README.md)–[100](lessons/100/README.md) | 恢复带数据的旧版，验收 PAY，换领域独立答辩 |

自 [018 立项](lessons/018/project.md) 起持续积累同一作品的失败样本、决策、测试和运行记录，最后交给[独立复核人](lessons/100/defense.md)。

## 选课与下载

按课号找一行。点课名在线阅读，点右侧链接下载该课完整工程。修订后下载链接会随课程更新。首次运行还需按课准备依赖和模型。进入下一课时解压到新目录，按[个人项目档案](docs/portfolio.md)带走自己的证据。

| 课号 | 讲义 | 完整工程 |
|---|---|---|
| 000 | [导读与起点自测](lessons/000/README.md) | [下载 000 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-000-fix2.zip) |
| 001 | [三张工单与第一份 AI 周报](lessons/001/README.md) | [下载 001 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-001-fix1.zip) |
| 002 | [规则、机器学习和生成模型各能做什么](lessons/002/README.md) | [下载 002 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-002-fix1.zip) |
| 003 | [从历史工单学一个风险分类器](lessons/003/README.md) | [下载 003 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-003-fix1.zip) |
| 004 | [一次参数更新里发生了什么](lessons/004/README.md) | [下载 004 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-004-fix1.zip) |
| 005 | [为周报选择合适的模型](lessons/005/README.md) | [下载 005 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-005-fix1.zip) |
| 006 | [让同一份脚本连接本地推理服务](lessons/006/README.md) | [下载 006 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-006-fix1.zip) |
| 007 | [一个工单编号会占多少 Token](lessons/007/README.md) | [下载 007 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-007-fix1.zip) |
| 008 | [从编号查表到向量相似度](lessons/008/README.md) | [下载 008 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-008-fix1.zip) |
| 009 | [把分数变成权重与加权结果](lessons/009/README.md) | [下载 009 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-009-fix1.zip) |
| 010 | [Transformer 怎样读取前文](lessons/010/README.md) | [下载 010 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-010-fix1.zip) |
| 011 | [同一问题为什么会有不同答案](lessons/011/README.md) | [下载 011 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-011-fix1.zip) |
| 012 | [答案很流畅，事实从哪里来](lessons/012/README.md) | [下载 012 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-012-fix1.zip) |
| 013 | [追问时，模型还记得什么](lessons/013/README.md) | [下载 013 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-013-fix1.zip) |
| 014 | [把业务需求写成可测试的提示](lessons/014/README.md) | [下载 014 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-014-fix1.zip) |
| 015 | [用示例教会格式，也要防止照抄](lessons/015/README.md) | [下载 015 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-015-fix1.zip) |
| 016 | [让模型输出可执行校验的周报草稿](lessons/016/README.md) | [下载 016 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-016-fix1.zip) |
| 017 | [一轮对话能放多少资料、花多少钱](lessons/017/README.md) | [下载 017 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-017-fix1.zip) |
| 018 | [建立会随课程长大的评测集](lessons/018/README.md) | [下载 018 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-018-fix1.zip) |
| 019 | [让模型申请调用第一个业务工具](lessons/019/README.md) | [下载 019 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-019-fix2.zip) |
| 020 | [从一次调用走到 Agent Loop](lessons/020/README.md) | [下载 020 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-020-fix2.zip) |
| 021 | [把执行边界放进 Harness](lessons/021/README.md) | [下载 021 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-021-fix2.zip) |
| 022 | [让 Agent 通过 MCP 发现工具](lessons/022/README.md) | [下载 022 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-022-fix2.zip) |
| 023 | [把周报工作方法提炼成 Skill](lessons/023/README.md) | [下载 023 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-023-fix2.zip) |
| 024 | [用 LangChain JS 实现同一个助手](lessons/024/README.md) | [下载 024 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-024-fix2.zip) |
| 025 | [框架到底帮我们省了什么](lessons/025/README.md) | [下载 025 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-025-fix2.zip) |
| 026 | [在浏览器里演示只读项目助手](lessons/026/README.md) | [下载 026 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-026-fix2.zip) |
| 027 | [先用一段纪要回答谁负责交样](lessons/027/README.md) | [下载 027 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-027-fix2.zip) |
| 028 | [让需求文档与会议纪要带着出处入库](lessons/028/README.md) | [下载 028 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-028-fix1.zip) |
| 029 | [段落切在哪里会改变引用质量](lessons/029/README.md) | [下载 029 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-029-fix1.zip) |
| 030 | [用 BM25 替代手工挑选证据](lessons/030/README.md) | [下载 030 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-030-fix1.zip) |
| 031 | [用 BGE 与 sqlite-vec 找回不同措辞的资料](lessons/031/README.md) | [下载 031 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-031-fix1.zip) |
| 032 | [用 Hybrid Search 融合关键词和向量排名](lessons/032/README.md) | [下载 032 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-032-fix1.zip) |
| 033 | [用 Rerank 比较规则排序与模型评分](lessons/033/README.md) | [下载 033 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-033-fix1.zip) |
| 034 | [给检索和生成分别打分](lessons/034/README.md) | [下载 034 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-034-fix1.zip) |
| 035 | [文档更正或撤权后旧索引还能用吗](lessons/035/README.md) | [下载 035 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-035-fix1.zip) |
| 036 | [区分当前对话、长期偏好和项目事实](lessons/036/README.md) | [下载 036 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-036-fix1.zip) |
| 037 | [从自然语言提取并更新可撤销的偏好](lessons/037/README.md) | [下载 037 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-037-fix1.zip) |
| 038 | [让语义记忆召回尊重项目与有效期](lessons/038/README.md) | [下载 038 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-038-fix1.zip) |
| 039 | [用同一组记忆对照自研模块与 Hindsight](lessons/039/README.md) | [下载 039 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-039-fix1.zip) |
| 040 | [上下文工程如何处理互相矛盾的信息](lessons/040/README.md) | [下载 040 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-040-fix1.zip) |
| 041 | [预算不足时怎样保住关键证据](lessons/041/README.md) | [下载 041 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-041-fix1.zip) |
| 042 | [把业务术语变成可以查询的定义](lessons/042/README.md) | [下载 042 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-042-fix1.zip) |
| 043 | [从十六条事件复算本周首次完成数](lessons/043/README.md) | [下载 043 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-043-fix1.zip) |
| 044 | [为一份周报冻结获准使用的证据快照](lessons/044/README.md) | [下载 044 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-044-fix1.zip) |
| 045 | [区分查一个问题与汇总全部文档](lessons/045/README.md) | [下载 045 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-045-fix1.zip) |
| 046 | [把命令行周报提炼成可复用的应用服务](lessons/046/README.md) | [下载 046 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-046-fix1.zip) |
| 047 | [在 SQLite 中保存会话、任务和幂等请求](lessons/047/README.md) | [下载 047 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-047-fix1.zip) |
| 048 | [从只读页面到可以选资料的 React 工作台](lessons/048/README.md) | [下载 048 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-048-fix1.zip) |
| 049 | [用 SSE 观察周报生成并处理断线取消](lessons/049/README.md) | [下载 049 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-049-fix1.zip) |
| 050 | [冻结五段私稿并从同一版本导出 Word](lessons/050/README.md) | [下载 050 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-050-fix1.zip) |
| 051 | [按接收人的共同权限重建分享版本](lessons/051/README.md) | [下载 051 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-051-fix1.zip) |
| 052 | [在干净环境启动并验收周报工作台](lessons/052/README.md) | [下载 052 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-052-fix1.zip) |
| 053 | [只修改指定段落并保留人工修订](lessons/053/README.md) | [下载 053 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-053-fix1.zip) |
| 054 | [一项事实从十二更正到十五会影响哪里](lessons/054/README.md) | [下载 054 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-054-fix1.zip) |
| 055 | [把评论和复核任务交给已有权限的同事](lessons/055/README.md) | [下载 055 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-055-fix1.zip) |
| 056 | [让审核只对确认过的版本和受众生效](lessons/056/README.md) | [下载 056 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-056-fix1.zip) |
| 057 | [这套工作台到底为谁节省了时间](lessons/057/README.md) | [下载 057 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-057-fix1.zip) |
| 058 | [用状态机管理周报审核](lessons/058/README.md) | [下载 058 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-058-fix1.zip) |
| 059 | [用 LangGraph 重组补证流程](lessons/059/README.md) | [下载 059 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-059-fix1.zip) |
| 060 | [让审批在进程重启后继续](lessons/060/README.md) | [下载 060 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-060-fix1.zip) |
| 061 | [处理退回重做与过期审批](lessons/061/README.md) | [下载 061 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-061-fix1.zip) |
| 062 | [让 Agent 先提交延期调查计划](lessons/062/README.md) | [下载 062 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-062-fix1.zip) |
| 063 | [拆分风险分析与数据核对任务](lessons/063/README.md) | [下载 063 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-063-fix1.zip) |
| 064 | [比较固定流程、单 Agent 和多 Agent](lessons/064/README.md) | [下载 064 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-064-fix1.zip) |
| 065 | [把模拟用户换成可验证的登录身份](lessons/065/README.md) | [下载 065 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-065-fix1.zip) |
| 066 | [计算谁能读、审或导出周报](lessons/066/README.md) | [下载 066 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-066-fix1.zip) |
| 067 | [阻断资料中的伪指令与越权调用](lessons/067/README.md) | [下载 067 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-067-fix1.zip) |
| 068 | [撤权后立即拒绝旧请求](lessons/068/README.md) | [下载 068 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-068-fix1.zip) |
| 069 | [沿数据血缘收回失效的会议纪要](lessons/069/README.md) | [下载 069 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-069-fix1.zip) |
| 070 | [只收回一名成员的资料权限](lessons/070/README.md) | [下载 070 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-070-fix1.zip) |
| 071 | [从 SQLite 并发领取到 PostgreSQL 迁移对照](lessons/071/README.md) | [下载 071 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-071-fix2.zip) |
| 072 | [从本地队列理解 Redis 与 BullMQ 的分工](lessons/072/README.md) | [下载 072 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-072-fix1.zip) |
| 073 | [让失联任务安全转交给新执行者](lessons/073/README.md) | [下载 073 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-073-fix1.zip) |
| 074 | [区分可重试失败、取消和人工接管](lessons/074/README.md) | [下载 074 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-074-fix1.zip) |
| 075 | [跨天审批恢复与 Temporal 的执行历史](lessons/075/README.md) | [下载 075 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-075-fix1.zip) |
| 076 | [用事务发件箱补发遗漏的事件](lessons/076/README.md) | [下载 076 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-076-fix1.zip) |
| 077 | [为同一审批任务选择恢复机制](lessons/077/README.md) | [下载 077 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-077-fix1.zip) |
| 078 | [把本地查工单工具接到分页服务](lessons/078/README.md) | [下载 078 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-078-fix1.zip) |
| 079 | [让项目助手按订阅生成周五草稿](lessons/079/README.md) | [下载 079 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-079-fix1.zip) |
| 080 | [审批后只创建一张跟进工单](lessons/080/README.md) | [下载 080 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-080-fix1.zip) |
| 081 | [比较 Saga、TCC 与混合发布](lessons/081/README.md) | [下载 081 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-081-fix1.zip) |
| 082 | [评估模型答案与业务结果](lessons/082/README.md) | [下载 082 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-082-fix1.zip) |
| 083 | [沿一次请求追查错误来源](lessons/083/README.md) | [下载 083 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-083-fix1.zip) |
| 084 | [统一模型网关与预算受控的路由](lessons/084/README.md) | [下载 084 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-084-fix1.zip) |
| 085 | [提示词工程进阶与版本回归](lessons/085/README.md) | [下载 085 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-085-fix1.zip) |
| 086 | [用单变量实验定位系统瓶颈](lessons/086/README.md) | [下载 086 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-086-fix1.zip) |
| 087 | [为风险分类建立微调前基线](lessons/087/README.md) | [下载 087 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-087-fix1.zip) |
| 088 | [从 TypeScript 数组到 Python 张量](lessons/088/README.md) | [下载 088 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-088-fix1.zip) |
| 089 | [用一个小分类器跑通训练循环](lessons/089/README.md) | [下载 089 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-089-fix1.zip) |
| 090 | [按业务事件切分数据并防止泄漏](lessons/090/README.md) | [下载 090 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-090-fix1.zip) |
| 091 | [监督微调的输入与训练目标](lessons/091/README.md) | [下载 091 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-091-fix1.zip) |
| 092 | [用 LoRA 完成参数高效微调](lessons/092/README.md) | [下载 092 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-092-fix1.zip) |
| 093 | [保存和装卸模型适配器](lessons/093/README.md) | [下载 093 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-093-fix1.zip) |
| 094 | [用未见样本盲测微调收益](lessons/094/README.md) | [下载 094 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-094-fix1.zip) |
| 095 | [本地模型配置注册、灰度与回滚](lessons/095/README.md) | [下载 095 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-095-fix1.zip) |
| 096 | [在固定分析与 Docker Sandbox 之间划定执行边界](lessons/096/README.md) | [下载 096 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-096-fix1.zip) |
| 097 | [从干净环境部署并恢复工作台](lessons/097/README.md) | [下载 097 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-097-fix1.zip) |
| 098 | [容量、成本与故障恢复演练](lessons/098/README.md) | [下载 098 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-098-fix1.zip) |
| 099 | [验收工作台的五段周报交付](lessons/099/README.md) | [下载 099 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-099-fix1.zip) |
| 100 | [独立产品交付与现场答辩](lessons/100/README.md) | [下载 100 完整 ZIP](https://github.com/eventang2015/build-ai-workspace/archive/refs/tags/lesson-100-fix2.zip) |

[更新与复验记录](docs/revisions.md) · [原始版本历史](docs/progress.md)
