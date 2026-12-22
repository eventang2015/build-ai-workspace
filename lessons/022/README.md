# 022　让 Agent 通过 MCP 发现工具

[019](../019/README.md) 把两个函数写进应用，[021](../021/README.md) 给它们加上执行限制。现在工单组把查询做成了 HTTP 接口。负责写周报的应用能不能先问“你提供哪些工具”，再决定把哪些交给模型？

本课从同一张 PAY-103 开始。目标是直连 HTTP 和经 MCP 查询拿到完全相同的五个字段。再分别停掉两段服务，判断哪一层出了问题。

## 先画清谁在和谁说话

MCP（Model Context Protocol，模型上下文协议）规定应用怎样向服务发现和调用能力。本课手写限定版本的最小子集。模型服务仍使用 019 的原生工具接口。

```text
Qwen  ← 工具描述 / 执行结果 →  Node 宿主
            工具申请 →  检查身份、范围、参数
                              │
                          MCP 客户端
                              │ stdin / stdout
                         独立 Node 子进程
                              │ HTTP GET
                        回环地址上的工单接口
```

- [工单接口](../../src/business.ts)只在 127.0.0.1 的系统分配端口监听。GET /projects/PAY/tickets 返回列表，加 /PAY-103 读详情。它只认识业务数据，沿用教学身份，未提供真实登录。数据仍来自同一份工单和详情。
- [MCP 服务端](../../src/stdio.ts)在子进程里把工具名和参数转成业务请求，重新检查请求范围。它向标准输出只写协议消息。
- [MCP 客户端](../../src/mcp.ts)由宿主启动，保存请求编号和等待中的回调。工具定义经本地允许列表比对后才进入模型的 tools。名称相同但参数定义变化也不通过。
- [宿主](run.ts)检查模型提出的动作，交给 dispatch。拿到数据后与直连结果逐字段比较，再把结果送回模型。Qwen 不直接访问工单接口。

## 站在一条消息旁看握手

固定采用 [2025-06-18 的初始化流程](https://modelcontextprotocol.io/specification/2025-06-18/basic/lifecycle)。[标准输入输出传输](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)用换行划分消息。JSON 字符串内部的换行会转义。把调试日志写进子进程的 stdout 会破坏协议，调试用 stderr。

打开[实际记录](observed.json)中的 wire。按数组顺序读，不用先看模型回答。

| 下标 | 方向与内容 | 要核对的事 |
|---|---|---|
| 0、1 | initialize 请求和响应 | 双方版本一致，服务声明 tools |
| 2 | 客户端通知 notifications/initialized | 没有 id，不等回包 |
| 3、4 | tools/list | 发现两个工具及 inputSchema |
| 5、6 | tools/call | 按请求 id 3 配对，解析结果的 text |

[工具协议](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)用 arguments 表示调用参数。对照模型 first message 在记录里的 assistant 字段，原生 function.arguments 是 JSON 字符串。先解析，再按 019 校验，最后发给子进程。

```ts
const result = await request('tools/call',{name:action.name,arguments:action.args},signal)
```

这里有三种编号。运行器调用编号用于反馈消息的 tool_call_id。宿主 callId 标识业务调度。MCP 消息 id 在这一条连接里给响应找回请求。它们都与工单号 PAY-103 不同。

客户端与 HTTP 读取共用 decode。若列表含重复编号、详情不是请求那一张或缺版本，立即失败。业务返回空详情时用 data 为 null 表示。接口断开时服务返回 isError，不能记成一条空记录。

## 动手运行

在快照根目录，按 [006](../006/README.md) 备好资源。前两条只需要本机 Node.js 和依赖，测试会自己启动并关闭临时接口和子进程。

```sh
npm ci
node --test test/mcp.test.ts
npm run mcp
npm test
npm run demo -- --model mock
```

真实入口先直连取基准，再启动 MCP 和本机模型。终端应显示“详情一致”，随后打印模型回传后的回答，最后显示“HTTP 停止和 MCP 停止均已检出”。新记录写入 `.local/mcp.json`。paths 中同一路径出现两次，因为分别走了直连和工具查询。

Windows x64、CPU 4 线程、Qwen 1.5B Q4_K_M、b13569、2048 窗口、温度 0、输出上限 128。模型就绪 2127 ms，从发出首轮问题到收到回传后的回答 7318 ms。两条读取均返回 PAY-103、阻塞、脱敏回调样本已延期、D、版本 1。人工核对这次原答五项都在。一个样本不能说明所有转述都可靠。

## 失败时从哪一段找

| 观察 | 首先检查 |
|---|---|
| MCP -32600 | 是否完成握手再取列表 |
| MCP -32602 | 名称、参数或项目是否合法 |
| 工单 HTTP 服务不可用 | 子进程还活着，先核对业务接口 |
| MCP 连接已关闭 | 管道已关闭，需重新建立会话 |
| 发现但未获批 | 用本地定义比对名称、说明、输入结构 |

[测试](../../test/mcp.test.ts)向工具清单加入额外定义、修改已有参数、直接发未知请求，再用固定统计应答验证 021 的 weekly 能通过 MCP 生成私稿。固定应答不计本机模型成功。测试还拒绝跨项目的 HTTP 请求。此处只实现单页、固定版本、本地只读通道，未做通用 SDK、远程授权、进度通知或服务端取消。客户端停止等待不代表 HTTP 读取被撤回。

**迁移。** 为个人项目标出哪些字段来自业务接口，哪些来自工具协议。设想服务新增一个导出工具，用零底层调用证明它不会自动获权。[自查](answer.md) 下一课再把“什么时候查哪项资料”从工具定义里分离出来。
