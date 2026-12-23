# 从零构建企业级 AI 产品

**修订版 `lesson-100-fix2`**　[本课讲义](lessons/100/README.md)。先运行 `node lessons/000/check.mjs` 和 `node lessons/019/pay.mjs`。对照最终入口，再用 018 的原题解释一项可省略的组件，最后由复核人另出未见题。 [初版提交](https://github.com/eventang2015/build-ai-workspace/commit/a49aaa7ed0dc9f509160a9672a07a0b47277632e)。原课记录按当时版本阅读，最新包请从[选课页](https://github.com/eventang2015/build-ai-workspace#选课与下载)获取。

这套课写给有编程经验、第一次做 AI 产品的开发者。用 16 篇、100 节正课，把三张工单上的命令行脚本做成能核对证据、审核和撤回周报的 PAY 工作台。默认用本机 CPU、Qwen、SQLite 和 sqlite-vec，无需独显或付费 API。

**当前快照 · [100 独立产品交付与现场答辩](lessons/100/README.md)**

用三批虚构单据复核设备交接，修改事实、制造超时、核对重试并撤权。工具与示例可独立运行。学员的自选作品和现场答辩单独验收。

第一次来请先读 [000 导读](lessons/000/README.md)。各课用对应标签的完整 ZIP，旧课以当时的代码和运行说明为准。全系列的逐课结果与限制见[进度和下载](docs/progress.md)与[十二次阶段检查](docs/review.md)。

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

- [100 独立产品交付与现场答辩](lessons/100/README.md)
- [099 验收工作台的五段周报交付](lessons/099/README.md)
- [098 容量、成本与故障恢复演练](lessons/098/README.md)
- [097 从干净环境部署并恢复工作台](lessons/097/README.md)
- [096 在固定分析与 Docker Sandbox 之间划定执行边界](lessons/096/README.md)
- [095 本地模型配置注册、灰度与回滚](lessons/095/README.md)
- [094 用未见样本盲测微调收益](lessons/094/README.md)
- [093 保存和装卸模型适配器](lessons/093/README.md)
- [092 用 LoRA 完成参数高效微调](lessons/092/README.md)
- [091 监督微调的输入与训练目标](lessons/091/README.md)
- [090 按业务事件切分数据并防止泄漏](lessons/090/README.md)
- [089 用一个小分类器跑通训练循环](lessons/089/README.md)
- [088 从 TypeScript 数组到 Python 张量](lessons/088/README.md)
- [087 为风险分类建立微调前基线](lessons/087/README.md)
- [086 用单变量实验定位系统瓶颈](lessons/086/README.md)
- [085 提示词工程进阶与版本回归](lessons/085/README.md)
- [084 统一模型网关与预算受控的路由](lessons/084/README.md)
- [083 沿一次请求追查错误来源](lessons/083/README.md)
- [082 评估模型答案与业务结果](lessons/082/README.md)
- [081 比较 Saga、TCC 与混合发布](lessons/081/README.md)
- [080 审批后只创建一张跟进工单](lessons/080/README.md)
- [079 让项目助手按订阅生成周五草稿](lessons/079/README.md)
- [078 把本地查工单工具接到分页服务](lessons/078/README.md)
- [077 为同一审批任务选择恢复机制](lessons/077/README.md)
- [076 用事务发件箱补发遗漏的事件](lessons/076/README.md)
- [075 跨天审批恢复与 Temporal 的执行历史](lessons/075/README.md)
- [074 区分可重试失败、取消和人工接管](lessons/074/README.md)
- [073 让失联任务安全转交给新执行者](lessons/073/README.md)
- [072 从本地队列理解 Redis 与 BullMQ 的分工](lessons/072/README.md)
- [071 从 SQLite 并发领取到 PostgreSQL 迁移对照](lessons/071/README.md)
- [070 只收回一名成员的资料权限](lessons/070/README.md)
- [069 沿数据血缘收回失效的会议纪要](lessons/069/README.md)
- [068 撤权后立即拒绝旧请求](lessons/068/README.md)
- [067 阻断资料中的伪指令与越权调用](lessons/067/README.md)
- [066 计算谁能读、审或导出周报](lessons/066/README.md)
- [065 把模拟用户换成可验证的登录身份](lessons/065/README.md)
- [064 比较固定流程、单 Agent 和多 Agent](lessons/064/README.md)
- [063 拆分风险分析与数据核对任务](lessons/063/README.md)
- [062 让 Agent 先提交延期调查计划](lessons/062/README.md)
- [061 处理退回重做与过期审批](lessons/061/README.md)
- [060 让审批在进程重启后继续](lessons/060/README.md)
- [059 用 LangGraph 重组补证流程](lessons/059/README.md)
- [058 用状态机管理周报审核](lessons/058/README.md)
- [057 这套工作台到底为谁节省了时间](lessons/057/README.md)
- [056 让审核只对确认过的版本和受众生效](lessons/056/README.md)
- [055 把评论和复核任务交给已有权限的同事](lessons/055/README.md)
- [054 一项事实从十二更正到十五会影响哪里](lessons/054/README.md)
- [053 只修改指定段落并保留人工修订](lessons/053/README.md)
- [052 在干净环境启动并验收周报工作台](lessons/052/README.md)
- [051 按接收人的共同权限重建分享版本](lessons/051/README.md)
- [050 冻结五段私稿并从同一版本导出 Word](lessons/050/README.md)
- [049 用 SSE 观察周报生成并处理断线取消](lessons/049/README.md)
- [048 从只读页面到可以选资料的 React 工作台](lessons/048/README.md)
- [047 在 SQLite 中保存会话、任务和幂等请求](lessons/047/README.md)
- [046 把命令行周报提炼成可复用的应用服务](lessons/046/README.md)
- [045 区分查一个问题与汇总全部文档](lessons/045/README.md)
- [044 为一份周报冻结获准使用的证据快照](lessons/044/README.md)
- [043 从十六条事件复算本周首次完成数](lessons/043/README.md)
- [042 把业务术语变成可以查询的定义](lessons/042/README.md)
- [041 预算不足时怎样保住关键证据](lessons/041/README.md)
- [040 上下文工程如何处理互相矛盾的信息](lessons/040/README.md)
- [039 用同一组记忆对照自研模块与 Hindsight](lessons/039/README.md)
- [038 让语义记忆召回尊重项目与有效期](lessons/038/README.md)
- [037 从自然语言提取并更新可撤销的偏好](lessons/037/README.md)
- [036 区分当前对话、长期偏好和项目事实](lessons/036/README.md)
- [035 文档更正或撤权后旧索引还能用吗](lessons/035/README.md)
- [034 给检索和生成分别打分](lessons/034/README.md)
- [033 用 Rerank 比较规则排序与模型评分](lessons/033/README.md)
- [032 用 Hybrid Search 融合关键词和向量排名](lessons/032/README.md)
- [031 用 BGE 与 sqlite-vec 找回不同措辞的资料](lessons/031/README.md)
- [030 用 BM25 替代手工挑选证据](lessons/030/README.md)
- [029 段落切在哪里会改变引用质量](lessons/029/README.md)
- [028 让需求文档与会议纪要带着出处入库](lessons/028/README.md)
- [027 先用一段纪要回答谁负责交样](lessons/027/README.md)
- [026 在浏览器里演示只读项目助手](lessons/026/README.md)
- [025 框架到底帮我们省了什么](lessons/025/README.md)
- [024 用 LangChain JS 实现同一个助手](lessons/024/README.md)
- [023 把周报工作方法提炼成 Skill](lessons/023/README.md)
- [022 让 Agent 通过 MCP 发现工具](lessons/022/README.md)
- [021 把执行边界放进 Harness](lessons/021/README.md)
- [020 从一次调用走到 Agent Loop](lessons/020/README.md)
- [019 让模型申请调用第一个业务工具](lessons/019/README.md)
- [018 建立会随课程长大的评测集](lessons/018/README.md)
- [017 一轮对话能放多少资料、花多少钱](lessons/017/README.md)
- [016 让模型输出可执行校验的周报草稿](lessons/016/README.md)
- [015 用示例教会格式，也要防止照抄](lessons/015/README.md)
- [014 把业务需求写成可测试的提示](lessons/014/README.md)
- [013 追问时，模型还记得什么](lessons/013/README.md)
- [012 答案很流畅，事实从哪里来](lessons/012/README.md)
- [011 同一问题为什么会有不同答案](lessons/011/README.md)
- [010 Transformer 怎样读取前文](lessons/010/README.md)
- [009 把分数变成权重与加权结果](lessons/009/README.md)
- [008 从编号查表到向量相似度](lessons/008/README.md)
- [007 一个工单编号会占多少 Token](lessons/007/README.md)
- [006 让同一份脚本连接本地推理服务](lessons/006/README.md)
- [005 为周报选择合适的模型](lessons/005/README.md)
- [004 一次参数更新里发生了什么](lessons/004/README.md)
- [003 从历史工单学一个风险分类器](lessons/003/README.md)
- [002 规则、机器学习和生成模型各能做什么](lessons/002/README.md)
- [001 三张工单与第一份 AI 周报](lessons/001/README.md)
- [000 导读](lessons/000/README.md) · [样本](lessons/000/pay.json) · [进度与已复验下载](docs/progress.md)
- 在 [GitHub Tags](https://github.com/eventang2015/build-ai-workspace/tags) 找 `lesson-NNN`，选 ZIP 获得该课完整项目。只拷讲义文件夹会丢失共用代码。重现实验请选对应标签。
