# 046　把命令行周报提炼成可复用的应用服务

同事从命令行生成了本周周报。另一位同事想按同样口径从网页生成。若在服务端再写一遍统计，很容易把 [026](../026/README.md) 的三张工单和 [045](../045/README.md) 的首次完成数混在一起。先回答一个问题：如果两边都写 12，却有一边漏掉了解码失败的文件，这两份结果算一致吗？

本课做工作台的第一步。把“按当前身份生成一份周报”做成可直接调用的函数，再用 NestJS 把它接到一个本地 HTTP 接口。先验证输入输出约定，再接真实生成。页面仍可从 026 的入口运行，交互式新页面在后续课程加入。

## 先运行固定响应

在完整 ZIP 的根目录使用 [Node 24](../001/README.md#install)，建议与实测的 24.21.0 一致。

```sh
npm ci
npm ci --prefix workbench --ignore-scripts
npm run reports -- --fixed
npm run reports:check -- --fixed
```

第二条只安装[工作台依赖](../../workbench/package.json)。NestJS common、core 和 platform-express 12.7.6（MIT）分别提供路由与组件声明、应用容器和 HTTP 适配。reflect-metadata 0.2.2、RxJS 7.8.2（Apache-2.0）支持元数据与异步处理。[独立锁文件](../../workbench/package-lock.json) 固定公共 npm 包、版本和摘要。首次联网准备可以给两条安装命令都追加 `--cache .cache/npm --no-audit`，复制该缓存到同平台机器，离线再加 `--offline`。模型资源另外按 [006](../006/README.md) 准备。

第三条会打印一份 JSON。检查 mode 为 fixed。taskId 标识本次工作，draftId 标识本次产出的私稿。两者各自生成，重试会产生新编号。本课用固定教学成员林和内存库，不提供真正登录，也不保存私稿。

最后一条实际打开本地端口，用相同的请求跑命令行处理函数和 NestJS。只把[模型回答](sample.mjs)固定下来。MCP 工具、SQLite、文件解析、检索与授权检查照常执行。预期 `REPORTS PASS fixed 12 6 2 6`。四个数字依次是完成数、来源种数、缺失文件数、两个入口合计调用生成函数的次数。

## 把同一业务操作放在哪里

先画出数据的流向。虚线以外的 CLI 与 HTTP 负责不同的输入输出工作。

```text
终端参数 → cli       ┐
                      ├── generate(服务端成员, 请求) → 一份私稿
HTTP JSON → create   ┘             │
                         ┌────────┴────────┐
                   Skill → MCP       偏好、C51、授权清单
                    查阻塞依据        检索、统计、核验
```

1. 读 [application.ts](../../src/application.ts) 的 parseReport。请求只能写 project 和可选的 first（risk 或 total）。用户不能在 JSON 里指定成员、模型或获准文件。先校验请求，再按当前成员查偏好和快照。
2. 读 createReports。它接收数据库与生成引擎，返回一个生成函数。把依赖从外部传进来叫做依赖注入。同一个函数既可以用固定引擎，也可以用真正的 complete。HTTP 请求不能自行决定切换引擎。
3. 沿 [runTask](../../src/workspace.ts) 进入原有周报 Skill。MCP 查询样本列表与 PAY-103，程序校验结果并对照 D v1。三单里的 2 只参与旧工单的复核。新的首次完成数由 C51 的 16 行记录复算。
4. [brief](../../src/coverage.ts) 继续核对交样约定与数字。它在保留原有 report 的同时提供 summary、risk 和 documents 三部分，新入口可按偏好移动整段。调用模型前和交付时复查证据与权限。省去最后一次检查会让生成期间撤销的材料留在交付里。
5. 比较来源时按来源和版本一起去重。C51 已有 NOW、D、MIN、T17-E1，本次成功的三份文件又带来 KEEP、MIN、REQ。MIN v1 出现两次，合并后是六个来源。文档覆盖仍按五份可见文件算，清单中失败和待处理的两份单独呈现。

## 再接 HTTP

打开 [main.mjs](../../workbench/main.mjs)。先把数据库和模型交给 createReports，再绑定服务端决定的成员。这个 generate 就是两个入口收到的同一个业务操作。

```js
const generate=createReports(db,engine).bind(null,author)
```

[api.mjs](../../workbench/api.mjs) 中的 ReportsController 是处理 HTTP 请求的对象。Post 声明动作，Body 取出 JSON，Inject 指明构造时要注入的对象。为保留 Node 直接运行课程源码的方式，示例在普通 JavaScript 里显式调用装饰器函数。下列代码把标识 reports 与生成函数对应起来，容器创建控制器时按标识找到它。可对照 [NestJS 的值提供者用法](https://docs.nestjs.com/fundamentals/custom-providers#value-providers-usevalue)。

```js
Module({controllers:[ReportsController],providers:[{provide:reports,useValue:generate}]})(AppModule)
```

先在一个终端启动固定响应服务。

```sh
npm run reports -- --fixed --api
```

在另一个 PowerShell 终端执行以下命令，按提示粘贴上一步打印的 http 地址，不要添加末尾斜杠。

```powershell
$origin = Read-Host '本机地址'
Invoke-RestMethod -Uri "$origin/api/reports" -Method Post -Headers @{Origin=$origin} -ContentType 'application/json' -Body '{"project":"PAY","first":"total"}'
```

成功响应为 201。first 只在本次把总数放到前面，省略时恢复样本中确认过的风险优先。把 PAY 换成 OPS 或在正文加 user 应得到 400。若返回 403，检查地址、Origin 和内容类型。Origin 检查用于限制浏览器的跨来源调用，终端也能设置这个头，不能把它当作登录凭据。这里只监听回环地址，使用虚构资料。

用 Ctrl+C 停止自己刚启动的服务。若出现 503，检查终端里的 MCP、模型和证据错误。服务不会改用固定答案。缺模块时，核对是否漏了第二条安装命令。

## 如果两边一起错了

两个入口都调用 generate。假如这里误把 045 的成功文档数当成完成数，两个入口仍会给出相同的 3。验收还需要一份独立判据。

先合上工作台代码，打开 [043 原始投递](../043/events.json)。本批的发生与知悉时刻都在当周，按行排好。划掉测试、作废和重复，抄下有效的任务号，核对有没有一个任务对应多个入选事件。把这份清单放在两路结果旁边，先查数值，再查 NOW 的版本。

运行 `node lessons/046/source.mjs`。它只对这 16 行已知输入做[独立点数](source.mjs)，没有复用 countWeek，也没有实现通用历史统计。固定响应下，先让两个入口都成功，再撤掉 NOW v1 的读取权，仅允许 v2。冻结的 C51 仍要求 v1。先写下两次请求能否交付，以及生成调用计数应该增加多少。

看到“未获准读取证据”和 HTTP 503 时，先从服务日志判断是在读快照还是请求模型时失败。这版控制器把普通读取异常映射到 503，明确的 ReportDenied 才映射到 403。不能据此认为模型服务不可用，或换一次调用方式就可以继续用旧证据。

## 最后换真实模型

```sh
npm run models:prepare
npm run reports:check
npm test
npm run brief -- --list
npm run pay -- --ticket PAY-103
npm run demo -- --model mock
```

[检查脚本](check.mjs)先跑固定契约，额外用两次 HTTP 请求核对 ORDER PASS total risk，再启动本机 Qwen。分别观察命令行处理函数和真实 HTTP 的结果。预期 REPORTS PASS qwen 12 6 2 6。单独试用时，`npm run reports` 交付一份命令行私稿，`npm run reports -- --api` 启动接口，两者都会自行启动模型，不要同时占用 18081。

打开 `.local/reports.json`，contract 是固定对照，real.a 和 real.b 是两个入口的结果，real.calls 是六次模型输入与原答。对照时忽略新分配的编号，逐项比对来源和缺口。一次实测如下。

| 操作 | 命令行输入 / 输出词元 | 生成耗时 | HTTP 输入 / 输出词元 | 生成耗时 |
|---|---|---:|---|---:|
| 旧工单核对 | 65 / 25 | 3620 ms | 65 / 25 | 1741 ms |
| 交样问答 | 135 / 45 | 4138 ms | 135 / 42 | 3564 ms |
| 首次完成 | 469 / 8 | 5142 ms | 469 / 8 | 427 ms |

两次工单与两次首次完成原答均通过。交样原答一次写“12月22日”，少了“前”，另一次只写“12月”。两次出处都写“无”。程序依据 M1 交付同样的期限和来源。第二路复用了已启动的运行器，以上耗时仅覆盖生成请求，不能据此判定 HTTP 比命令行快。

实测 Windows x64、i5-10400、32 GB、Node 24.21.0。沿用 006 的 Qwen2.5-1.5B-Instruct Q4_K_M、1,117,320,736 字节、摘要前缀 6a1a2eb6d156、模板前缀 4e9918361c28、b13569、四线程 CPU、单槽 2048、温度 0。就绪 2181 ms，服务进程峰值工作集 1,818,624,000 字节。应用层限制外连，付费 API 费用 0。物理断网、低配、真人和生产待验。

类型检查及 173 项测试通过。非法项目和伪造用户在生成前被拒绝。覆盖仍为 3/5，工单来源 D v1，模拟三单仍为 2。[服务测试](../../test/application.test.ts)注入错误总数和中途撤权，分别验证数字纠正与停止输出。这里只检查两个入口的一致性。重复点击与服务重启留到下一课解决。

**个人项目**　把[档案](../../docs/portfolio.md)中 045 的字典带到两个入口，独立核对计数和依据清单，保留换版后两路拒绝的实测。下一课沿用同一输入和主体做重复提交。另可给门店退款交接设计命令行和 HTTP 的共同输入。两路各交付一份结果，允许排版顺序不同。造一个“完成数相同、缺失项不同”的失败例，再给一个不得发起生成的输入。[参考答案](answer.md)
