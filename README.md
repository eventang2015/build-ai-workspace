# 从零构建企业级 AI 产品

**修订版 `lesson-012-fix1`**　[本课讲义](lessons/012/README.md)。运行 `node lessons/012/phrases.ts`，先看相同的拒绝结果，再逐句说明缺的是格式还是依据。 原版 `lesson-012` 保留。以下原课记录按当时版本阅读。

**当前快照 · [012 答案很流畅，事实从哪里来](lessons/012/README.md)**

第 2 篇验收。给 PAY-103 增加四组延期材料，分别判定模型原答、程序接管和可交付内容。

使用 [Node.js 24、npm](lessons/001/README.md#install) 和 [006 的本机 Qwen 资源](lessons/006/README.md)。解压完整项目后，在根目录执行。预置后保留本机回环，端口 18081 需空闲。

```sh
npm ci
npm run models:prepare
npm run report:why
npm test
node lessons/000/check.mjs
node lessons/011/decode.ts
npm run demo -- --model mock
node --test --test-name-pattern=同日 test/evidence.test.ts
```

四题业务结论依次为原因未知、原因未知、规则变更、记录冲突。原答可能不同，查看 `.local/why.json`。若全部判为未知，分开查原答和实际传入的材料。最后一条检查把同日发生写成因果时能否被拒绝。模拟周报仍交付 2 和 PAY-103。

## 选课与下载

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
