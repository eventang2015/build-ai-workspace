# 019　让模型申请调用第一个业务工具

同事只问“PAY-103 怎么了”，为什么要把整个项目都塞进提示？现在让程序提供两个只读函数。模型先选函数，程序核对权限，拿到结果后再请它回答。

先预测两件事。模型把 PAY-103 写成了 PAY-999，查询应该失败还是查无记录？它写成 OTHER-103 呢？回想 [016](../016/README.md) 的格式校验和 [018](../018/README.md) 的独立判分。两条请求都能是合法 JSON，程序处理方式却不同。

## 把查询先写成普通函数

打开 [tools.ts](../../src/tools.ts) 的 ticketStore。listTickets 从[三张工单](../000/pay.json)取出编号和状态。getTicket 按完整编号取一条，合并[详情表](details.json)的备注、版本和来源。PAY-103 的 D 沿用 [012 的交样登记](../012/cases.json)。只能据此说样本已延期，不能确定原因或指派负责人。

在项目根目录运行。最后两条预期退出 1，可逐条观察。

```sh
npm ci
node src/query.ts listTickets PAY
node src/query.ts getTicket PAY PAY-103
node src/query.ts getTicket PAY PAY-999
node src/query.ts getTicket PAY OTHER-103
node src/query.ts listTickets OPS
```

[命令行](../../src/query.ts) 先在本地装入虚构样本，用教学会话 reader、PAY 模拟当前身份和项目。没有接公司登录。用同一条 dispatch 通道分别传入列表和详情请求。正确查询第二条应见 status 为 ok，data 含 PAY-103、阻塞、脱敏回调样本已延期、D 和版本 1。

## 让模型描述一次调用

Function Calling（函数调用）在这里分成**提出请求、执行函数、回传观察**三个步骤。工具描述告诉模型函数用途和参数格式。先手写一份应用约定的动作对象。

```json
{"name":"getTicket","args":{"project":"PAY","id":"PAY-103"}}
```

模型只填工具名和业务参数。程序从自己持有的会话取用户，检查名字是否允许、字段是否刚好、项目是否一致、编号是否属于 PAY 的十进制编号。这里的 authorize 要求编号从非零数字开始，教学数据仅允许一个项目。若以后添加项目，要先定义成员关系和编号规则，不能删掉这道检查。

```ts
const action = authorize(session,proposal)
if (typeof action === 'string') return {status:'denied', reason:action} as const
const callId = randomUUID()
```

通过后才生成宿主调用编号。读数据时只进入两个明写的函数分支。模型输出的工具名不会被当成代码运行。记录调用编号方便把一次查询和返回值配对。它没有授予任何权限，也不能用来阻止重复执行。

| 返回 | 例子 | 业务调用次数 | 接下来怎么做 |
|---|---|---:|---|
| ok | PAY-103 | 1 | 展示经核对的状态与来源 |
| empty | PAY-999 | 1 | 提示检查编号，保留查无记录的结果 |
| denied | OTHER-103、OPS、未知工具 | 0 | 不返回数据，检查请求范围 |
| fault | 存储读取抛出错误 | 1 | 显示读取失败，不能写成零工单 |

## 先只移动一段 JSON

把上面的动作放在 assistant.content 里，另做一份把工具名放在 tool_calls[0].function.name，参数字符串放在同一项的 arguments。用户、项目、工单号都不换。先按下面三种接收方式猜业务读取次数。

| 宿主约定 | 实际收到 | 该从哪里取参数 |
|---|---|---|
| 应用动作 JSON | 只有正文 | content 解析出的 args |
| 原生函数调用 | 仍然只有相同正文 | 先检查 tool_calls 是否存在 |
| 原生函数调用 | 一次带编号的函数请求 | function.arguments 再解析一次 |

运行 `node lessons/019/envelope.mjs`。这是[人工构造协议消息](envelope.mjs)，参数交给真实的 dispatch。请指出为什么第二行不应该退回第一行的处理方式。接着只改项目成 OPS，即使第三行能解析出全部参数，也应该停在哪一层？用 read 入口的计数对照，别从 HTTP 请求数猜。

## 对照两种真实协议

按 [006](../006/README.md) 预置本机模型并留空 18081。运行下列命令。

```sh
npm run tools
node --test test/tools.test.ts
npm test
npm run demo -- --model mock
```

[实验入口](compare.ts) 固定同一对用户问题，先跑应用层，再跑[运行器原生调用](https://github.com/ggml-org/llama.cpp/blob/master/docs/function-calling.md)。两者提示和协议不同，不能用这次对照推断模型本身变强。

- application 给出动作约定，使用 response_format 约束 JSON，在 assistant.content 读字符串。通过校验才执行。题目所需数据取对后，程序把工具结果放进后续 user 消息，继续问一次。
- native 在请求的 tools 字段列出定义。本次响应在 assistant.tool_calls 里给出函数名、字符串 arguments 和运行器调用编号。先解析参数，复用同一个 authorize。回传时保留上一条 assistant 消息，再用 role 为 tool 的消息把 tool_call_id 指回运行器编号。结果内部还有宿主自己的 callId。
- 本实验只接受单次提议。原生分支若返回普通文字、多个调用或没有调用编号，就拒绝执行。两组都记录第二次回答，不再执行其中的动作。下课再引入循环。

[实测记录](observed.json)和新生成的 `.local/tools.json` 都能沿 first → result → feedback → last 核对。Windows x64、CPU 4 线程、Qwen 1.5B Q4_K_M、b13569、窗口 2048、温度 0、每次最多输出 128，启动 2122 ms。各行计时包括提议和回传后再次生成。

| 协议 | 问题 | 正确取数 | 第二次回答人工核对 | ms |
|---|---|---|---|---:|
| 应用层 | 本周列表 | 是 | 复述工具对象，末尾多了字符 | 7862 |
| 应用层 | PAY-103 | 是 | 再次提出查询，未回答 | 4381 |
| 原生 | 本周列表 | 是 | 三单状态正确 | 6433 |
| 原生 | PAY-103 | 是 | 状态、备注、来源与版本均正确 | 5421 |

两种协议各 2/2 取对数据，这是 correct 字段的含义。若要求“直接给同事可读的查询结果”，本次人工判读分别为 0/2、2/2。样本极小。实际查看数据用前面的 query 命令，实验里的自由文字不会自动交付。

## 验收与排错

若原生没有 tool_calls，核对服务版本、模板摘要、是否发送 tools 和实际 finish 字段。不要把正文中的 JSON 记成原生成功。若有调用但返回 denied，先比对参数键和项目，再看编号。测试通过计数器证明无权限时业务函数未执行，并单独注入读取失败。原有周报模拟仍需交付 2 和 PAY-103。

从[项目档案](../../docs/portfolio.md)挑一道 018 题，写出“为了纠正这次失误，必须读到哪一个字段”。以它为本课查询对象。将原题号、两种消息和读取次数留在自己的目录，026 再归档。

**个人项目。** 为自己的第二领域列一项只读查询，写出调用方可以填写的参数、宿主独立确定的身份范围、一个查无记录和一个越界输入。先预判调用次数，再对照[自查方法](answer.md)。下一课思考，拿到列表后还需不需要查详情？
