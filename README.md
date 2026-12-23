# 从零构建企业级 AI 产品

**修订版 `lesson-000-fix2`**　[本课讲义](lessons/000/README.md)。做完起点自测，沿着 PAY-103 看每次多问一句，程序要多做哪件事。 [初版提交](https://github.com/eventang2015/build-ai-workspace/commit/f3a8587d61e3327f7d28503b15789f834e4bfbd9)。原课记录按当时版本阅读，最新包请从[选课页](https://github.com/eventang2015/build-ai-workspace#选课与下载)获取。

**当前快照 · [000 导读与起点自测](lessons/000/README.md)**

周五下班前，PAY 项目负责人想知道完成了几项，还有哪张工单需要协调。你将从核对这两个事实开始，逐步写出能查资料、修订、审批和交付周报的工作台。适合会一门语言、刚开始学 AI 的开发者。

## 现在就跑

解压完整源码，进入能看到本文件和 `lessons` 的目录。准备 [Node.js 24](https://nodejs.org/dist/latest-v24.x/)（[安装与校验](lessons/000/README.md#setup)）。本课用内置模块，无需安装依赖、Git、模型或数据库。

```sh
node -v
node lessons/000/check.mjs
```

应先看到完成 2、阻塞 PAY-103，再看到拦截“完成 3 项”，退出码为 0。这个命令同时跑正反测试。试把脚本末尾 `checkCount(3)` 改为 `checkCount(2)`，应报 `Missing expected exception`，改回再跑。找不到脚本时检查解压后是否多了一层目录。

## 选课与下载

- [000 导读](lessons/000/README.md) · [样本](lessons/000/pay.json) · [进度与已复验下载](docs/progress.md)
- 在 [GitHub Tags](https://github.com/eventang2015/build-ai-workspace/tags) 找 `lesson-NNN`，选 ZIP 获得该课完整项目。只拷讲义文件夹会丢失共用代码。`main` 随写作推进，重现实验请选对应标签。

## 学习路线（规划）

先跑通 001–006 的本机命令行周报，再学模型如何生成文字、怎样核对证据。018 开始自选项目。026 做出只读助手，045 能核算业务口径，052 用浏览器交付周报。接着加入多人协作、权限和任务恢复，测量错误并尝试调优。099 验 PAY 工作台，100 由他人在陌生数据上验你的独立作品。

默认逐课引入 TypeScript、本地 Qwen、SQLite 和 sqlite-vec。核心路径面向普通 CPU，无需独显或付费接口。实际能力见各课记录。
