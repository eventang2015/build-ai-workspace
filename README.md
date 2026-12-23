# 从零构建企业级 AI 产品

**修订版 `lesson-006-fix1`**　[本课讲义](lessons/006/README.md)。依次看 doctor、`node lessons/006/probe.ts` 和 npm start。实测后把本机窗口、推理峰值填回 005，最后再比较第二个型号。 原版 `lesson-006` 保留。以下原课记录按当时版本阅读。

**当前快照 · [006 让同一份脚本连接本地推理服务](lessons/006/README.md)**

第 1 篇的命令行周报已接入真实 Qwen。比较模型自行统计与程序先统计的两份结果，亲手停一次服务。[查看 CPU 实测和原答](lessons/006/results.md)。

解压完整 ZIP，在项目根目录使用 [Node.js 24 和 npm](lessons/001/README.md#install)。准备 Windows x64 CPU 环境、curl、tar 和模型缓存。[下载、校验和离线导入](lessons/006/README.md) 后无需付费 API。

```sh
npm ci
npm test
node lessons/000/check.mjs
npm run demo -- --model mock
npm run models:prepare
npm run doctor
npm run model:verify
```

模拟回归应显示完成 2 项、阻塞 PAY-103。真实验收会自行启动和关闭实例。原题可能报错，换单应核对 1、PAY-201 和 PAY-203。超时和停机必须停止交付。看 `.local/verify-default.json` 中的原答和判定。若提示端口占用，先确认 18081 上是否已有自己的服务。

手动运行请先在终端 A 用 `npm run model:start`，再在 B 用 `npm start` 和 `npm start -- --facts-first`。在 A 停掉自己的实例，重跑 B 应退出 1。

## 选课与下载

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
