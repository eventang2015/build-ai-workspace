# 024　用 LangChain JS 实现同一个助手

## 哪段代码值得让框架替我们写

上一课 `assist` 选中“本周周报”以后，调用 `weekly`。把工单改成设备清单，你仍会写一段很像的代码。给模型一份工具说明，读出它选中的动作，等工具返回，把结果放进下一次请求。给两个完全不同的任务各写一遍这段往返，日后就得在两个地方修同一种错误。

可以像 [020](../020/README.md) 那样自己维护循环，也可以让一个现成的库组织循环，给它提供自己的模型和工具。**LangChain JS** 是这里拿来做对照的 JavaScript 框架。第一次读框架代码时，留意调用方向的变化。手写版是你写的循环在调用模型和工具。框架版是你把这些函数交出去，框架在适当的时机调用它们。你想在调用前后插入的检查，就通过这里说的**中间件**接回去。

现在画一条线，把 [023](../023/pay.mjs) 里“选哪份方法”“怎样循环”“工单从哪儿来”“能不能交稿”分开。只圈第二项。框架可以代管往返，周报的事实仍得从 PAY 来。能省多少维护工作，要看下一次加工具和排错时两边各需改什么。今天先保留原入口，另做一次能随时撤掉的对照。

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

## 先自己补一次转换

暂时不要打开 agent.ts。在项目根目录建 .local/bridge.mjs。写一个同步函数 `export function bridge(state,result,observe,Stopped)`。输入是当前状态与 [019](../019/README.md) 的完整调度结果。第三个参数是应用的观察函数，返回空值表示已把数据登记到 state，返回原因字符串意味着流程要停止。第四个参数是表示停止的错误类。请按以下契约写出函数体。

- 先用观察函数消费结果。成功时返回能被 JSON.parse 还原为整个 result 的字符串。只保留 data 会漏掉哪个编号？
- 若不允许继续，抛出 `new Stopped(原因)`。不要把故障消息伪装成正常观察。

运行 `node lessons/024/bridge.mjs --mine`。通过后再用 --reference 看[对照实验](bridge.mjs)并找出 agent.ts 内会调用它所对应逻辑的位置。再去掉更新状态的那一步，试试即使能解析字符串，宿主还知道应该查哪张单吗？预期检测“列表没有进入状态”。最后恢复实现，执行 `node --test --test-name-pattern=越权 framework/framework.test.ts`。数清两条路径的底层调用，必须都是零。转换函数本身只测交界处，框架集成以原应用测试为准。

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

**迁移与验收。** 关闭框架实验进程，单独运行手写入口。再向两条路径注入越界项目，核对实际业务读取次数。沿用[个人项目](../../docs/portfolio.md)在 023 留下的方法，给同一只读动作画出模型、工具、执行边界的对应位置。标出拿走框架后哪些校验仍要自己保留。[自查](answer.md)
