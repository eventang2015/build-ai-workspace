# 从零构建企业级 AI 产品

**修订版 `lesson-007-fix1`**　[本课讲义](lessons/007/README.md)。运行 `node lessons/007/history.ts`，对照两次模板渲染、分词长度和真实服务用量。 原版 `lesson-007` 保留。以下原课记录按当时版本阅读。

**当前快照 · [007 一个工单编号会占多少 Token](lessons/007/README.md)**

用真实 Qwen 分词器给同一段正文量三次长度。看清传输字节、正文编号和完整请求用量的差别。

准备 [Node.js 24 和 npm](lessons/001/README.md#install)，按 [006](lessons/006/README.md) 下载或离线导入 CPU 运行器与 1.5B 模型。解压完整项目，在根目录运行，端口 18081 需空闲。

```sh
npm ci
npm run models:prepare
node lessons/007/tokens.ts
npm test
node lessons/000/check.mjs
npm run demo -- --model mock
npm run model:verify
```

实验会自行开关本机服务。PAY-103 裸长度 5，套模板后 34，误把特殊标记当普通文字会数成 56。若与服务用量不符，查版本和特殊标记。模拟周报应显示 2 和 PAY-103。最后一条用真实 Qwen 验证错数拦截、超时和停机，详见 [运行记录](lessons/006/results.md)。

## 选课与下载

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
