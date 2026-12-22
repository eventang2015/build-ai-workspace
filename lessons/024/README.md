# 024　用 LangChain JS 实现同一个助手

有了 [021 的执行器](../021/README.md)、[022 的工具服务](../022/README.md) 和 [023 的工作方法](../023/README.md)，为什么还要学框架？这次先定一条可检查的边界。让框架接管模型与工具之间的循环。同一份用户授权、同一个完成数、同一条停止规则都不能因此改变。

先预测手写版和框架版查三张工单时应有的轨迹。第一步需要列表，第二步需要 PAY-103 详情，第三步选择结束。每组还要生成一次统计。试着数清楚模型实际请求比决策轮数多几次。

## 两个安装目录

根目录继续负责 PAY，框架实验另有 [package.json](../../framework/package.json) 和自己的锁文件。首次准备依赖需要联网。所有命令均从解压后的项目根目录执行。

```sh
npm ci
npm test
node lessons/020/check.ts
npm ci --prefix framework --ignore-scripts
npm test --prefix framework
```

前三条在框架未安装时就能跑。准备 [006](../006/README.md) 的运行器和模型后，手写路径还可单独跑 `npm run skills`。框架实验使用根目录的 TypeScript 和 Node 类型。两套依赖都预置过后可以给两条 ci 加 --offline 复装。若报 ENOTCACHED，需要先在联网环境按原锁文件备齐 npm 缓存，模型资源另行准备。

## 把手写的一轮映射到框架

从 [agent.ts](../../framework/agent.ts) 的 frameworkWeekly 开始读。LangChain JS 的 [createAgent](https://docs.langchain.com/oss/javascript/langchain/agents) 组织模型与工具之间的往返。[中间件](https://docs.langchain.com/oss/javascript/langchain/middleware/custom)允许在调用前后插入自己的检查。先读下面的表，再去找每个函数。

| 手写流程 | 框架对应位置 | 仍由项目决定 |
|---|---|---|
| 每轮开始 | wrapModelCall | Harness 轮数和总时限 |
| 依据当前状态发问 | LocalModel | prompt、模型地址和 JSON 动作结构 |
| 请求调用工具 | AIMessage 的 tool_calls | 先校验原始参数、授权和待查编号 |
| 实际读取 | tool 和 wrapToolCall | 再经 Harness、MCP 访问同一 HTTP 接口 |
| 新观察 | observe | 详情是否匹配、列表是否变化 |
| 生成私稿 | 没有工具请求的最后一条消息 | 核算完成数、阻塞与来源 |

本课专用模型适配器只服务这一项周报任务。它把经过校验的状态重新组装成与手写版相同的 Qwen 消息。框架保留消息历史，应用从工具的实际返回维护 rows 和 details，避免把旧文字重新当成证据。

模型仍只返回 019 的**应用层动作 JSON**。适配器把通过检查的动作转换为框架消息，生成给框架用的工具调用编号。即使日志中出现 tool_calls，也不能把它计成 Qwen 原生工具调用。适配器预先定义了动作菜单，bindTools 沿用本实例。工具范围由本次批准清单和执行器共同限制。

遇到 finish，程序先检查证据，再请求一次最终统计。draftFrom 核对成功才有私稿。尽管这两个模型请求发生在同一个框架模型节点里，记录 modelCalls 时仍分开计数。

## 核对依赖和故障处理

[锁文件](../../framework/package-lock.json)来自 npm 官方仓。直接依赖 langchain 1.6.13、@langchain/core 1.5.6、zod 4.6.6。此次锁定的 23 个包均声明 MIT，安装后文件逻辑大小合计 58,293,694 字节。保留锁文件的 integrity 和原许可信息。首次下载在这台机器花了约 12 分钟，其他网络可能不同。若出现 js-tiktoken/lite 缺失，先确认安装已完整结束，再核对目录和锁文件。

[独立入口](../../framework/run.ts) 在导入框架前通过 [offline.ts](../../framework/offline.ts) 关闭该进程自动追踪，模型请求只走本机服务。依赖树有追踪库不代表本实验需要托管账号。不要给实验配置付费模型。

工具出错时要特别留心。框架可能把异常包装成 ToolInvocationError 或 MiddlewareError。本课将程序明确要求停止的 Stopped 传回外层，防止它变成新一轮的观察消息。保留其他未识别的错误。[固定输入测试](../../framework/framework.test.ts)覆盖两条路径的正常、OPS 越权、五次重复、完成数写错和过早结束，也检查框架读失败后没有第二次生成。固定应答只检验程序分支。

## 对照真机数据

按项目根目录顺序执行，先复核随课记录，再重新推理。

```sh
node lessons/024/check.ts
npm start --prefix framework
node lessons/024/check.ts .local/framework.json
npm run demo -- --model mock
```

[复核器](check.ts)只用 Node 即可检查[原始记录](observed.json)里的锁文件摘要、技能摘要、动作、消息、读取路径与私稿。你应看到两条路径都列出 PAY 三张单，详情只读 PAY-103，交付“完成数：2”“阻塞编号：PAY-103”和 [D v1]。

Windows x64，Node 24.21.0，沿用 006 的 1.5B Q4_K_M、b13569、4 线程、2048 窗口、温度 0、输出上限 128。服务就绪 1911 ms。

| 实现 | 模型实际请求 | 工单读取 | 用时 ms |
|---|---:|---:|---:|
| 手写，先跑 | 4 | 2 | 7985 |
| 框架，后跑 | 4 | 2 | 5368 |

在 framework 那一行找 steps，依次为 model 1、tool listTickets、model 2、tool getTicket、model 3。逐项对照 modelCalls，看最后一个节点如何包含 finish 和最终统计两次请求。这次框架版用时更短，但它后跑，可能复用已经计算过的输入。下一课交替执行，并把固定响应单独拿出来测。

**迁移与验收。** 关闭框架实验进程，单独运行手写入口。再向两条路径注入越界项目，核对实际业务读取次数。给个人项目画出模型、工具、执行边界的对应位置。[自查](answer.md)
