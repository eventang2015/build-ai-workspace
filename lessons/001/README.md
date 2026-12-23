# 001　三张工单与第一份 AI 周报

先做完 [000](../000/README.md) 的读数练习。负责人现在想在交接会上直接念一句话。你把三张工单发给一个语言模型（根据输入接着生成文字的程序），它交来一份草稿。

> 完成数：2<br>
> 阻塞编号：PAY-103<br>
> 说明：所有工作均已结束。

先预测，000 的数字断言会报警吗？读完本课，你应该能亲手构造这个反例，并证明最后一句不会进入正式输出。

<a id="install"></a>
## 在新目录看结果

准备 [Node.js 24](../000/README.md#setup) 和随附的 npm（包管理器），从本课完整快照根目录运行。实测 Node 24.21.0、npm 11.19.0。

```sh
npm ci
npm test
node lessons/000/check.mjs
npm run demo -- --model mock
```

`npm ci` 按 [锁文件](../../package-lock.json) 重新安装项目依赖。TypeScript 5.9.3（Apache-2.0）负责检查类型，@types/node 24.10.1 和 undici-types 7.16.0（均为 MIT）描述接口。包来自 npm 公共仓，锁文件里的 resolved、integrity 分别给出下载地址和 npm 校验用的 SHA-512 摘要。要离线搬运，联网机在同一快照运行 `npm ci --cache .cache/npm --no-audit`，把该缓存目录随源码复制到目的机，运行 `npm ci --offline --cache .cache/npm --no-audit`。缺包时回联网机补齐。缓存不提交。

`npm test` 先用 `tsc --noEmit` 检查类型，再运行断言。运行脚本时 Node 直接擦除类型。`--` 后的参数交给我们的命令行程序，`mock` 显式选择一段写好的回答，没有发请求。找下面三处输出（原答用 `\n` 显示换行）。

```text
程序统计 {"done":2,"blocked":["PAY-103"]}
原答（说明待核） "完成数：2\n阻塞编号：PAY-103\n说明：还有工单需要协调。"
复核通过（仅两项事实）| 程序交付 本批完成 2 项，阻塞编号为PAY-103。
```

## 合上实现，独立写一次调用

先不要打开 model.ts。假设你接手的是一个普通 HTTP 客户端。它接收一段提示文字，把第一条候选的正文交给复核函数。下面只有两件事需要自己写，怎样把输入封进请求，以及怎样从响应中取出正文。先预测这三次请求各会走到哪里。

| 服务状态 | 服务返回的 JSON | 你负责的函数该怎么做 |
|---|---|---|
| 200 | `{"choices":[{"message":{"content":"甲"}}]}` | 返回字符串甲 |
| 200 | `{"choices":[{"message":{}}]}` | 抛出包含“缺少正文”的错误 |
| 503 | 即使正文看似完整 | 抛出包含 HTTP 503 的错误 |

```text
提示字符串 → 组装请求 → send → 查 HTTP 状态 → 取正文 → review 对原单
                              ↓             ↓            ↓
                           服务失败       格式失败      事实失败
```

在根目录新建 `.local/request.mjs`。这个练习文件用 JavaScript，省去类型声明，Node 24 可以直接执行。接口写成 `export async function qwen(input, timeoutMs, send)`。调用方会把发送函数作为第三个参数传进来，这样不用开模型就能看清请求。**只用传入的 send，不要直接调用 fetch。** 一题只发一次，禁止失败时返回预写答案。

1. 用 POST 访问 `http://127.0.0.1:18081/v1/chat/completions`，请求头 Content-Type 为 application/json，禁跟随重定向。把 `AbortSignal.timeout(timeoutMs)` 传给 signal，给慢请求设截止时间。
2. 请求体是 JSON 字符串。字段 model、temperature、max_tokens 分别填 qwen-local、0、128。messages 是仅含一条消息的数组，role 填 user，content 等于输入原文。试着传入带引号和换行的中文，避免手工拼接 JSON。
3. 等待响应，按表格处理。候选为空、正文全是空格或类型错误都要拒收。不要把第二个候选当作第一个。即使拿到字符串，也先不要相信它的内容。

```sh
node lessons/001/practice.ts --mine
```

通过时应看到 `REQUEST PASS 2 6 1`，分别表示两次不同输入的正文取值、六次协议拒绝和一次正文正确取出但事实出错。若第一题就失败，检查发送地址与 body。若 503 没停，检查读取正文与状态判断的先后。如果还没准备好自己的文件，可以先看下文，完成后再合上代码重写。[做完再核对](answer.md#request)

这一步练的是调用边界，记录为注入响应、真实推理零次。保留自己第一条失败及修复前后的输入。到 006 用同一组工单观察真实原答，再判断原因落在传输、取值还是事实层。

## 从数据到一句话

```text
pay.json → readTickets ┬→ count → 已知事实 ───────────┐
                       └→ prompt → Qwen 或 Mock → 原答 ┴→ review
                                                         ├→ 拒绝，保留原答
                                                         └→ 程序用已核事实成句
```

**第一步，先写不用模型的版本。** 打开 [report.ts](../../src/report.ts)。读入的文件要先检查形状、状态和编号唯一性。再用导读的筛选法，统计两行完成，提取一行阻塞。可以在根目录单独运行这部分。

```sh
node --input-type=module -e "import {readTickets,count} from './src/report.ts'; console.log(count(readTickets('lessons/000/pay.json')))"
```

这样的程序也叫宿主，它掌握输入和交付决定。不给模型发送统计答案，就能观察模型自行统计是否正确。我们用提示词（描述任务、输入及期望输出的文字）约定头两行写事实，第三行写说明。`prompt(rows)` 将原始三单序列化接到要求后面。终端会打印实际提示，限用虚构数据。

**第二步，发出一次请求。** 在 [cli.ts](../../src/cli.ts) 找到下面一行。右边只会走一条路径。

```ts
const raw = mode === 'mock' ? mock[sample] : await qwen(input)
```

打开 [model.ts](../../src/model.ts)。`fetch` 用 HTTP POST 把一个 JSON 对象发到本机。`model` 是服务端约定的别名，`messages` 中一条 user 消息携带刚才的提示。`temperature: 0` 请求按偏好最高的候选生成，不能保证事实正确。`max_tokens: 128` 限制输出的文本单元数，中文一字不一定正好一个单元。60 秒仍未完成就中止。

```ts
const result = await response.json()
const content = result?.choices?.[0]?.message?.content
```

请求成功只代表拿到了响应。外层 JSON 中 `choices` 是候选列表，取第一项的正文才得到三行字符串。`?.` 在缺字段时返回 undefined，下一步检查会明确拒绝空正文。单测注入固定 HTTP 响应验证这一段，显式 Mock 直接从正文开始。

**第三步，拆开判定。** `review` 先核对三行格式，再比较完成数，把阻塞编号分别排序后逐项比对。只比较长度会把另一张工单当作正确答案。只比较去重后的集合又会放过重复编号。没有阻塞要显式写“无”。这一步不能判定说明里有没有胡编日期，因此只展示原答供人检查，用已核实字段生成交付句。开篇的例子会通过两项事实核对，错误说明留在原答。这也是下一课要解决的边界。这里的交付只打印到终端。

## 让它失败三次

逐条执行，均应退出 2，保留原答并显示“未交付”。退出码可看 PowerShell 的 `$LASTEXITCODE` 或 Bash 的 `$?`。

```sh
npm run demo -- --model mock --sample wrong
npm run demo -- --model mock --sample missing
npm run demo -- --model mock --file lessons/001/changed.json
```

| 只改什么 | 预期在哪一步拒绝 |
|---|---|
| 模拟回答完成 3 | 完成数不符 |
| 模拟回答阻塞编号为无 | 阻塞编号不符 |
| [交换两张单的状态](changed.json)，回答仍是旧的 | 总数仍对，程序期待 PAY-101 |

<a id="local"></a>
## 默认入口与停机诊断

`npm start` 访问 `http://127.0.0.1:18081/v1/chat/completions`，仅连接本机，禁止跟随重定向。未准备服务时应看到“本机 Qwen 请求失败”和地址，退出 1。没有自动切换到模拟或云端。初学时可以先完成上面的逻辑实验，006 集中准备校验过的模型、实测 CPU 推理并复查原题。

已有本地资源的读者可用 [llama.cpp](https://github.com/ggml-org/llama.cpp/releases) 的 CPU 版 llama-server 和 [Qwen2.5-1.5B-Instruct GGUF](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) 的 Q4_K_M 文件。先核对各自发布页的许可与文件摘要。将已验证的模型存为 `.local/model.gguf`，在能调用该程序的终端运行下面的命令，另开终端执行 `npm start`。只用 Ctrl+C 停止自己启动的实例。

```sh
llama-server -m .local/model.gguf --alias qwen-local --host 127.0.0.1 --port 18081 -ngl 0 -c 2048 -np 1 -t 4 -b 128
```

连接失败先看服务是否启动完毕和端口是否一致。HTTP 503 要查服务是否就绪。能看到原答但报“需要三行”时，比较字段名、空行与额外标题。记录失败，别把它改成成功样本。本课实测停机诊断与显式模拟，真实模型输出待 006。

## 验收与迁移

从 [测试](../../test/report.test.ts) 找到说明写成“全部完成”的用例。能说清原答哪里错、程序检查了什么、交付为何没带上这句话，再换一份 [客服交接单](support.json)。请手写三行，交换阻塞单顺序，再重复一个编号看看。提示是分别问“有几张”和“是哪几张”。[参考实现](answer.md)

下一课，统计、预测风险和叙述现状，各自应该交给谁？
