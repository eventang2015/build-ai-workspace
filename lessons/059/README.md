# 059　用 LangGraph 重组补证流程

上一课林知道缺的是会议纪要。今天只给一次最多查看两份材料的机会。第一份是需求记录，第二份可能是纪要，也可能是保留期限说明。如果查完两份都没有纪要，系统该怎么办？

先做一个预测。输入按 REQ、KEEP、MIN 排列。第三份恰好是答案。若程序为了“成功”读了第三份，就破坏了本轮权限范围内约定的次数限制。正确做法是在第二次之后交还给人判断。

## 从上一课的业务操作拆出五个步骤

本课是独立对照实验，沿用 [058](../058/README.md) 的同一份业务实现。每条路线用不同任务号从头生成，互不借用已经找到的结果。先读[共享操作与手写循环](../../graph/steps.ts)。

| 节点 | 实际动作 | 交给下一个节点的信息 |
|---|---|---|
| generate | 根据 KEEP 生成并冻结周报，提交后按演练要求退回 | 任务号、v4 和摘要 |
| verify | 重读本人可见的最新版本，核对版本摘要及两处数字 | 检查轨迹 |
| search | 按事先指定的顺序读取一个候选，核对可见性与版本 | 查过的资料编号、版本及找到的纪要定位 |
| attach | 复用 supply 重新读取纪要原句，补入风险段并转交 | v5 和待复审结果 |
| handoff | 保持原稿和退回原因 | 交给人工处理的结果 |

这里的查找是按指定文件逐一核对，不是语义排名实验。只有 MIN 中已知的交付约定原句可以作为这次补证。每次读取候选计一次，保存前再核对同一份依据属于写入校验，另行说明。访问被拒会停止并报告错误，不能悄悄跳过，或把权限不足解释成内容不存在。

状态中没有保存数据库连接、会话令牌和整份正文。它保存的是任务号、当前版号、摘要、候选编号、尝试列表、证据定位和执行轨迹。节点使用进程内传入的服务与身份，访问正文时仍要鉴权。这个练习里的提交和退回是测试脚本代教学身份操作，尚未等待真人。

## 先读手写循环

这里把源码里根据节点名调用处理函数的一行展开，方便逐条跟踪。

```ts
let state=await h.generate(initial(input))
while(true) {
  state=h.verify(state)
  const next=route(state)
  if(next==='attach') return h.attach(state)
  if(next==='handoff') return h.handoff(state)
  state=h.search(state)
}
```

跟着指尖走一遍。先检查是否已取得证据。有就补入。没找到且已查过两次，或候选已经耗尽，就转人工。其他情况才查下一份。若把“已经查满两次”放在“已有证据”之前，刚好在第二次查到的那份也会被错误丢弃。

为什么这个 while 循环能停？每次继续都使 attempts 长度增加 1，且只有长度小于 2 才能继续。上限约束写在业务判断里，即使外部框架换掉，仍须保留。节点内还会再检查一次，不能直接额外调用 search。

## 现在替换调度代码

[图实现](../../graph/loop.ts)使用 LangGraph JS。可以把图理解为节点和连接节点的边。普通边表示执行完就去下一步，条件边根据当前状态决定下一步。对照[官方 Graph API 的边与条件边](https://docs.langchain.com/oss/javascript/langgraph/graph-api#edges)。

```ts
.addEdge('generate','verify')
.addConditionalEdges('verify',({job})=>route(job),['search','attach','handoff'])
.addEdge('search','verify')
```

这里给 verify 只接一条条件路由。它每次返回一个节点名。search 回到 verify，attach 与 handoff 都通向 END。Annotation.Root 声明一个 job 字段。每次节点都返回更新后的整份 job，一个时刻只走一条路径，没有多个分支同时写同一字段。compile 生成可运行对象，invoke 提交初始值。另设递归步数上限 12，只用来发现接线错误，不能替代两次资料限制。

## 在 CPU 上重跑

使用完整快照根目录和 Node 24。模型准备与离线导入见 [052](../052/README.md)。graph 目录使用自己的 [package.json](../../graph/package.json) 和[锁文件](../../graph/package-lock.json)，直接依赖 npm 公共仓的 @langchain/langgraph 1.8.1、@langchain/core 1.5.6、zod 4.6.6，三项均为 MIT。首次安装也可在网络可用时先填充 npm 缓存，随后加入 --offline 从完整缓存复装。缺包应恢复依赖，不能切到云端。复用[关闭自动追踪的入口](../../framework/offline.ts)，不用安装此前 framework 目录的依赖。

```sh
npm ci
npm ci --prefix graph --registry=https://registry.npmjs.org --ignore-scripts
npm test --prefix graph
npm ci --prefix encoder --ignore-scripts
npm ci --prefix workbench --ignore-scripts
npm run models:prepare
npm run encoder:prepare
node graph/check.mjs
npm test
node --test test/workflow.test.ts test/approval.test.ts
npm run reports:check -- --fixed
npm run team:check -- --fixed
npm run brief -- --list
npm run pay -- --ticket PAY-103
npm run demo -- --model mock
npm ci --prefix qa --ignore-scripts
node qa/product.mjs
```

[固定输入测试](../../graph/loop.test.ts)先验证第一份找到、第二份找到、第三份才有、清单为空四种情况。再关闭 MIN 的读取权，核对直接访问时确实拒绝，第三份才出现时根本没有读取。图本身在这些测试里真实执行，生成与向量编码使用固定响应。

[本机实验](../../graph/check.mjs)让手写和框架各处理三组输入。第三组实际传入 REQ、KEEP、MIN，故意把纪要放在预算之外。检查 `.local/loop.json` 的 paths。逐组比较任务生成后的五段文字、引文、节点顺序、补证次数和业务终态。任务号和耗时各自保留，不要求相等。图结束只表示本轮不再检索。查到了还要等人复审，没查到则持续退回。两者都不能直接产生审批或收件记录。

## 六份任务的实测

`LOOP PASS 6 12`。[六条轨迹](observed.json)来自本次运行。不同任务分别生成周报，程序逐对核对了五段文字、引文、实际读取列表和状态。表中耗时从各自调用开始计到返回，包括本次生成和业务读写。

| 输入顺序 | 两条路线都读取了 | 最后一个节点 | 业务记录 | 手写 ms | 图 ms |
|---|---|---|---|---:|---:|
| MIN | MIN | attach | v5 待复审 | 11,123 | 2,105 |
| REQ、MIN | REQ、MIN | attach | v5 待复审 | 2,106 | 1,906 |
| REQ、KEEP、MIN | REQ、KEEP | handoff | v4 仍退回 | 1,943 | 1,885 |

第三组两次检索之后执行的完整序列如下。手写和图都没有取得第三份的定位，也没有补入新版本。

```text
generate → verify → search → verify → search → verify → handoff
```

前两组都找到 minutes.pdf 第 2 页的交付约定。六份任务都保留“延期原因未核实”，审批数和交付数均为零。第一轮总由手写实现先跑，两种实现共享同一个推理进程。单次耗时受启动后的首次请求、缓存和机器负载影响，不能据此得出图框架更快的结论。

Windows x64、i5-10400、32 GB、Node 24.21.0。使用 llama.cpp b13569 和 Qwen2.5-1.5B-Instruct Q4_K_M，权重 1,117,320,736 字节，SHA-256 前缀 `6a1a2eb6d156`，模板前缀 `4e9918361c28`。CPU 四线程，单槽，窗口 2048，批量 128，GPU 卸载 0，温度 0。选材使用本机 BGE 中文小模型与 sqlite-vec。

| 实验 | 就绪 ms | 请求数 | 输入 token | 输出 token | 请求累计 ms | 服务峰值工作集（字节） |
|---|---:|---:|---:|---:|---:|---:|
| 补证循环 | 2,102 | 12 | 3,528 | 198 | 18,587 | 1,814,769,664 |
| 工作台重启 | 1,900 | 4 | 1,196 | 66 | 8,402 | 1,815,285,760 |

两组共 16 次请求，输入 4,724 个、输出 264 个 token。原答中八次工单结果均为完成 2 项、阻塞 PAY-103，八次周报均为“本周首次完成12项。” 真实模型负责生成，是否允许读下一份由程序判断。

根测试 210 项、分块测试两项、独立图测试两项通过。Edge 145.0.3800.82 工作台回归完成两份文档的权限隔离、偏好与遗忘、Word 读回（11,337 字节）。重启后原回执仍只有一张，六位接收人读到同版，访客被拒，恢复未再请求模型。固定响应的报告与任务回归通过，资料处理仍显示 3/5，PAY-103 保持阻塞。本机资源已备，测试进程使用限制外连的代理并保留回环，付费 API 费用 0。未验证整机断网、8 GB 设备、桌面 Word、真人协作或生产环境。

**排错**　如果单独在 graph 中启动测试，看到 `ENOENT` 和 `graph/lessons/000/pay.json`，说明相对路径从错误的目录开始了。npm 脚本先在 graph 内检查类型，再回到快照根目录运行测试。也可在根目录执行 `node --test graph/*.test.ts`。不要复制一份工单来掩盖路径问题。

若出现第三次查找，检查 attempts 是否每次都带回新状态，再查 verify 是否额外接了无条件的搜索边。第二次明明找到了却转人工，先看条件判断顺序。若框架报找不到包，检查安装目录和 npm 缓存，根目录的 npm ci 不会自动安装 graph 下的包。

**个人项目**　让交接单按顺序核验签收记录。准备首个命中、最后一次命中、预算耗尽三组材料。手写和图各跑一次，保存每次触发顺序、证据及停止原因。[验收示例](answer.md)

下一课会让两份任务都停在人工确认处，进程重启后只恢复其中一份。
