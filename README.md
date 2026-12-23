# 从零构建企业级 AI 产品

**修订版 `lesson-024-fix2`**　[本课讲义](lessons/024/README.md)。对照上一课的控制台，找出框架替代的调用和仍须保留的业务判断。 [初版提交](https://github.com/eventang2015/build-ai-workspace/commit/9613a0978ec0975a04da111e5fecd3f2b655720f)。原课记录按当时版本阅读，最新包请从[选课页](https://github.com/eventang2015/build-ai-workspace#选课与下载)获取。

**当前快照 · [024 用 LangChain JS 实现同一个助手](lessons/024/README.md)**

保留独立手写入口，在 framework 子目录对照同一套 PAY 工具、模型与验收。

在完整 ZIP 的项目根目录使用 [Node.js 24 和 npm](lessons/001/README.md#install)。按 [006](lessons/006/README.md) 准备本机 CPU 运行器与 Qwen。预置后保留回环，端口 18081 需空闲。

```sh
npm ci
npm run models:prepare
npm test
node lessons/000/check.mjs
npm run demo -- --model mock
node lessons/024/check.ts
npm ci --prefix framework --ignore-scripts
npm test --prefix framework
npm start --prefix framework
```

模拟回归应交付 2 和 PAY-103。用 `node lessons/024/check.ts .local/framework.json` 检查新结果。只跑手写版时省略带 --prefix 的三条命令，运行 `npm run skills`。 若服务无法启动，用 `npm run doctor` 核对文件和端口。

## 选课与下载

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
