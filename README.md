# 从零构建企业级 AI 产品

**修订版 `lesson-001-fix1`**　[本课讲义](lessons/001/README.md)。先合上实现，按请求与响应契约写调用。用 `node lessons/001/practice.ts --reference` 对照自己的 `--mine`，再查缺字段、服务错误与合规错数。 原版 `lesson-001` 保留。以下原课记录按当时版本阅读。

**当前快照 · [001 三张工单与第一份 AI 周报](lessons/001/README.md)**

PAY 负责人想知道本批完成几项、卡在哪张单。用 TypeScript 请求候选周报，再从原始数据复核。适合会一门语言、初学 AI 的开发者。

解压到新目录，在含 package.json 的根目录使用 [Node.js 24 和 npm](lessons/000/README.md#setup)。没有数据库。首次安装需联网，也可[预备离线缓存](lessons/001/README.md#install)。

```sh
npm ci
npm test
node lessons/000/check.mjs
npm run demo -- --model mock
npm run demo -- --model mock --sample wrong
```

前四步成功，模拟周报应显示完成 2 项、阻塞 PAY-103。最后一步故意报 3 项，应看到“完成数不符”，退出 2。`npm start` 默认请求[本机 Qwen](lessons/001/README.md#local)，未开服务会提示地址并退出 1。找不到 tsc 时检查是否在根目录安装了开发依赖。

## 选课与下载

- [001 三张工单与第一份 AI 周报](lessons/001/README.md)
- [000 导读](lessons/000/README.md) · [样本](lessons/000/pay.json) · [进度与已复验下载](docs/progress.md)
- 在 [GitHub Tags](https://github.com/eventang2015/build-ai-workspace/tags) 找 `lesson-NNN`，选 ZIP 获得该课完整项目。只拷讲义文件夹会丢失共用代码。`main` 随写作推进，重现实验请选对应标签。

## 学习路线（规划）

先跑通 001–006 的本机命令行周报，再学模型如何生成文字、怎样核对证据。018 开始自选项目。026 做出只读助手，045 能核算业务口径，052 用浏览器交付周报。接着加入多人协作、权限和任务恢复，测量错误并尝试调优。099 验 PAY 工作台，100 由他人在陌生数据上验你的独立作品。

默认逐课引入 TypeScript、本地 Qwen、SQLite 和 sqlite-vec。核心路径面向普通 CPU，无需独显或付费接口。实际能力见各课记录。
