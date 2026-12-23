# 从零构建企业级 AI 产品

**修订版 `lesson-036-fix1`**　[本课讲义](lessons/036/README.md)。运行 `node lessons/036/grid.mjs`，沿横向检查证据，沿纵向检查段序，复用 035 的跟踪题。 原版 `lesson-036` 保留。以下原课记录按当时版本阅读。

**当前快照 · [036 区分当前对话、长期偏好和项目事实](lessons/036/README.md)**

让林先看风险，陈先看统计。跨进程保留一次明确确认的顺序，再换用户与项目核对。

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
npm run revise -- init
npm run memory -- once
npm run memory -- show 林 PAY
npm run memory -- save 林 PAY risk 确认
npm run memory -- compare
npm run memory -- show 林 PAY
node lessons/036/check.ts
```

生成需 [006 的 Qwen](lessons/006/README.md)。看到 ORDER PASS 6 后，检查林和陈的 PAY 顺序不同、原文相同，OPS 不含 PAY 事实。请用新目录从空偏好表开始。

## 选课与下载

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
- 在 [GitHub Tags](https://github.com/eventang2015/build-ai-workspace/tags) 找 `lesson-NNN`，选 ZIP 获得该课完整项目。只拷讲义文件夹会丢失共用代码。`main` 随写作推进，重现实验请选对应标签。

## 学习路线（规划）

先跑通 001–006 的本机命令行周报，再学模型如何生成文字、怎样核对证据。018 开始自选项目。026 做出只读助手，045 能核算业务口径，052 用浏览器交付周报。接着加入多人协作、权限和任务恢复，测量错误并尝试调优。099 验 PAY 工作台，100 由他人在陌生数据上验你的独立作品。

默认逐课引入 TypeScript、本地 Qwen、SQLite 和 sqlite-vec。核心路径面向普通 CPU，无需独显或付费接口。实际能力见各课记录。
