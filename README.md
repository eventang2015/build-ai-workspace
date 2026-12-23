# 从零构建企业级 AI 产品

**修订版 `lesson-003-fix1`**　[本课讲义](lessons/003/README.md)。从 `node lessons/003/lock.ts first` 开始，先对四单封存预测，调参后另用两单比较。两轮分开报告。 原版 `lesson-003` 保留。以下原课记录按当时版本阅读。

**当前快照 · [003 从历史工单学一个风险分类器](lessons/003/README.md)**

给十张虚构工单按时间分组。先让程序找出提醒阈值，再用较晚的四张单检验它。

解压完整 ZIP，在含 package.json 的目录使用 [Node.js 24 与 npm](lessons/001/README.md#install)。首次联网安装或按链接准备离线缓存。无需模型和数据库。

```sh
npm ci
npm test
node lessons/000/check.mjs
npm run demo -- --model mock
node lessons/003/risk.ts
node lessons/003/risk.ts --strip
node --test --test-name-pattern=拒绝 test/risk.test.ts
```

周报回归应交付 2 项、阻塞 PAY-103。两次实验都应得到阈值 3、误报 H-9、漏报 H-8。最后一项验证未成熟标签会被拒绝。若找不到记录，检查根目录的 .local。 若找不到 tsc，请在根目录安装开发依赖。`npm start` 仍默认请求[本机 Qwen](lessons/001/README.md#local)。

## 选课与下载

- [003 从历史工单学一个风险分类器](lessons/003/README.md)
- [002 规则、机器学习和生成模型各能做什么](lessons/002/README.md)
- [001 三张工单与第一份 AI 周报](lessons/001/README.md)
- [000 导读](lessons/000/README.md) · [样本](lessons/000/pay.json) · [进度与已复验下载](docs/progress.md)
- 在 [GitHub Tags](https://github.com/eventang2015/build-ai-workspace/tags) 找 `lesson-NNN`，选 ZIP 获得该课完整项目。只拷讲义文件夹会丢失共用代码。`main` 随写作推进，重现实验请选对应标签。

## 学习路线（规划）

先跑通 001–006 的本机命令行周报，再学模型如何生成文字、怎样核对证据。018 开始自选项目。026 做出只读助手，045 能核算业务口径，052 用浏览器交付周报。接着加入多人协作、权限和任务恢复，测量错误并尝试调优。099 验 PAY 工作台，100 由他人在陌生数据上验你的独立作品。

默认逐课引入 TypeScript、本地 Qwen、SQLite 和 sqlite-vec。核心路径面向普通 CPU，无需独显或付费接口。实际能力见各课记录。
