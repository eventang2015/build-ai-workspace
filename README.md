# 从零构建企业级 AI 产品

**修订版 `lesson-035-fix1`**　[本课讲义](lessons/035/README.md)。用 `node lessons/035/wording.mjs` 追踪同一来源两版原文、模型输入与最终引用。把跟踪题正式记入 035。 原版 `lesson-035` 保留。以下原课记录按当时版本阅读。

**当前快照 · [035 文档更正或撤权后旧索引还能用吗](lessons/035/README.md)**

从空库导入资料，故意中断更正，再重启并发布。使用 [006](lessons/006/README.md) 的本机 Qwen 和 031 的 BGE，在周报查看交样原文。

在完整 ZIP 根目录使用 [Node.js 24 和 npm](lessons/001/README.md#install)。首次联网安装，按 [031](lessons/031/README.md) 准备和校验 BGE 或导入离线资源。无需旧库、独显或密钥。

```sh
npm ci
npm ci --prefix encoder --ignore-scripts
npm run encoder:prepare
npm test
node lessons/000/check.mjs
npm run demo -- --model mock
npm run vector -- doctor
npm run models:prepare
npm run rag:score
npm run revise -- init
npm run revise -- interrupt
npm run revise -- status
npm run revise -- resume
npm run revise -- add lessons/035/retention.md
npm run revise -- find "支付凭据要保存多久？"
npm run desk:library
```

在终端给出的网址点“生成周报”，核对验证组、12 月 26 日前、amended.md 第 2 页。按 [035](lessons/035/README.md) 从另一个终端撤权后再生成，交样改为未核实，工单仍阻塞。每轮使用全新目录，按 Ctrl+C 结束页面服务。

## 选课与下载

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
- 在 [GitHub Tags](https://github.com/eventang2015/build-ai-workspace/tags) 找 `lesson-NNN`，选 ZIP 获得该课完整项目。只拷讲义文件夹会丢失共用代码。`main` 随写作推进，重现实验请选对应标签。

## 学习路线（规划）

先跑通 001–006 的本机命令行周报，再学模型如何生成文字、怎样核对证据。018 开始自选项目。026 做出只读助手，045 能核算业务口径，052 用浏览器交付周报。接着加入多人协作、权限和任务恢复，测量错误并尝试调优。099 验 PAY 工作台，100 由他人在陌生数据上验你的独立作品。

默认逐课引入 TypeScript、本地 Qwen、SQLite 和 sqlite-vec。核心路径面向普通 CPU，无需独显或付费接口。实际能力见各课记录。
