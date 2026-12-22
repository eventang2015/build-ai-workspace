# 047　在 SQLite 中保存会话、任务和幂等请求

第一次点“生成”，页面还没收到回复。你又点了一次。两条请求都到达了服务端。要不要做两份周报？如果第二次明确把顺序改为总数优先，服务端还有资格直接给你第一份吗？

[046](../046/README.md) 已把生成收进同一个函数，但每次调用都会拿到新编号。本课增加一个可重试的入口。用同一请求键和同样参数重复提交，只登记一次，后续读取已登记的任务。这就是这里的幂等约定。它约束的是结果，运行中的响应与完成后的响应可以不同。

## 先跑看得见的竞争

在完整快照根目录用 [Node 24](../001/README.md#install) 执行。工作台安装和离线缓存见 046。第一次只用固定模型回答，数据库、HTTP 请求和 MCP 都实际运行。

```sh
npm ci
npm ci --prefix workbench --ignore-scripts
npm run team:check -- --fixed
node --test test/tasks.test.ts
```

[验收脚本](check.mjs) 建立三个教学会话，同时发出八次相同 POST。找到 TASK PASS fixed，数一下有几个不同的任务号。可以在脚本的 ids.size 断言处打断点。预期一行任务、一份私稿、三次模型函数调用。三次是同一轮生成中分别核对阻塞、交样和首次完成。若有两次生成，计数会变成六。先不要用耗时推断是否重复。

## 画清四个编号

| 标识 | 谁分配 | 解决什么问题 |
|---|---|---|
| 会话令牌 | 服务端选择身份后生成 | 这次请求代表谁，是否已过期或注销 |
| 请求键 | 客户端首次发起一次工作时选择 | 断线重发时找到同一次意图 |
| 任务号 | 服务端首次登记时保存 | 跟踪运行、完成或失败 |
| 私稿号 | 服务端分配，成功才存入私稿表 | 定位实际产物 |

[team.ts](../../src/team.ts) 用 accounts、memberships 和 sessions 管理身份。模拟登录选择 author、member 或 guest，服务器返回一次随机令牌，在表里存摘要与一小时后失效的时刻。后续把令牌放进 Authorization 请求头。请求正文没有指定用户的权力。林和陈同在 PAY，只有林能看林的私稿。访客可以建立演练会话，没有项目成员资格。

这是本机身份选择器。能访问教学端口的人都能选择林。只放虚构资料，不对外开放端口。演练记录不写入令牌，数据库和运行日志也不提交。

## 把容易出错的顺序写出来

试想两个请求都先 SELECT，发现没有结果，各花十几秒生成，再去 INSERT。哪怕最后一条插入失败，推理也已经重复了。把登记提前，看看 [tasks.ts](../../src/tasks.ts) 的 claim。

```sql
INSERT INTO tasks_weekly VALUES(?,?,?,?,?,?,'running')
ON CONFLICT(user,project,request_key) DO NOTHING
```

唯一约束的三部分缺一不可。只按请求键会让同事相互占用键。只按成员和项目又会让第二次真正的新任务无法登记。SQLite 在同一条写入中裁决冲突，检查 changes 就能区分首次请求和重放。

1. **登记。** 在短事务内查会话和成员关系，尝试写任务。首次请求确认材料范围后提交。重放则核对已保存的规范参数。只交换 JSON 字段顺序不影响结果。切换模式、改变顺序或把默认值改为显式选择，都视为不同意图，同键返回 409。
2. **生成。** 只有首次请求调用 046 的应用服务。等待模型时没有写事务，其他请求能读到 running。脚本在每次模型调用处断言 db.isTransaction 为 false。
3. **保存。** 再开一个短事务，复查会话、成员和证据。只有 running 可以转成 ready。在同一个事务内插入私稿，drafts.task 唯一。若保存失败，两步一起回滚。可捕获的生成错误记为 failed。同键再次提交会收到失败状态，不会悄悄消耗第二轮推理。
4. **读取。** 按任务号和当前用户一起查，继续核对成员关系以及每个原始来源的读取权。缺失文件的名称也属于受保护信息。复制别人的任务号会收到 404。同组成员用同一个请求键可以登记自己的任务，双方不会读到彼此的正文。

## 自己发一对请求

一条命令 `npm run team -- --fixed` 可以在本机启动[教学服务](../../workbench/team.mjs)。复制打印的 http 地址，另开 PowerShell 执行下面的代码。不要把会话令牌粘贴进讲义、日志或截图。此处用变量保存。

```powershell
$origin = Read-Host '教学服务地址'
$session = Invoke-RestMethod -Method Post -Uri "$origin/api/login" -Headers @{Origin=$origin} -ContentType 'application/json' -Body '{"handle":"author"}'
$headers = @{Origin=$origin;Authorization="Bearer $($session.token)";'Idempotency-Key'='week-51'}
$job = Invoke-RestMethod -Method Post -Uri "$origin/api/tasks" -Headers $headers -ContentType 'application/json' -Body '{"project":"PAY"}'
$job.id
$job.draft.draftId
Invoke-RestMethod -Uri "$origin/api/tasks/$($job.id)" -Headers $headers
```

保留相同请求键，再执行提交那一行，核对编号。给 JSON 加上 `"first":"risk"` 应冲突，即使当前偏好恰好也是风险优先。若确实需要另一份结果，请换新的请求键。用 Ctrl+C 关闭自己启动的服务。再次启动时端口可能变化，同一份文件中的私稿和会话仍在，登录失效后重新选择同一成员即可读取。

固定模式和默认真实模式分别写 `.local/team-fixed.sqlite` 与 `.local/team-qwen.sqlite`。检查脚本每次在 .local 下新建独立 replay 目录，不要求旧库。第一次装载 045 的材料和 046 的偏好，之后再开同一个库不会重置已有授权。

## 真实生成与重启验收

按 [006](../006/README.md) 准备本机文件，保留 18081 空闲。执行下面的整组检查。team:check 会先重跑固定模式，再启停本机 Qwen。

```sh
npm run models:prepare
npm run team:check
npm test
npm run reports:check -- --fixed
npm run brief -- --list
npm run pay -- --ticket PAY-103
npm run demo -- --model mock
```

实测两组均为 1 个 ready、7 个 running 的首次响应。返回顺序和首次状态分布可能随调度变化，必须保持同一任务号。检查脚本把 NestJS 服务和 SQLite 连接关闭，再从同一路径重新启动。重启前后的正文和私稿号完全相同，任务表 1 行、私稿表 1 行，生成函数调用保持 3 次。检查 `.local/tasks.json` 的 real.states、first、calls 与 totals。没有结束宿主 Node 进程，也没有模拟突然断电。

| 故障试验 | 预期及实测 |
|---|---|
| 缺会话或已注销 | 401，不返回正文 |
| 访客生成 | 403，模型调用不增加 |
| 陈在正文里写 user 为林 | 400，在调用模型前拒绝 |
| 陈或访客读林的任务号 | 404，无私稿内容 |
| 同键改参数 | 409，任务数不增加 |
| 第三次模型调用中退出 | 单元测试中登记失败，私稿数为 0，重放不再调用 |

Windows x64、i5-10400、32 GB、Node 24.21.0，类型检查和 177 项测试通过。实际 HTTP 由脚本发出，手动双终端待验。真实 CPU Qwen2.5-1.5B-Instruct Q4_K_M，文件 1,117,320,736 字节，摘要前缀 6a1a2eb6d156，模板前缀 4e9918361c28，b13569、四线程、单槽 2048、温度 0。就绪 2590 ms，进程峰值工作集 1,789,493,248 字节。工单、交样、统计分别为 65/25、135/45、469/8 输入与输出词元，用时 3155、5195、4501 ms。工单和统计原答通过，交样缺“前”且来源为“无”，已据 M1 拦截纠正。最终交付 12 项。应用层限制外连，付费 API 费用 0。低配、物理断网、真人与生产待验。

旧接口固定契约通过，覆盖仍为 3/5，D v1 仍阻塞，三单模拟为 2。若 401 先重新选择身份，若 404 先核对当前成员和服务用库。running 只表示已经登记。若服务在生成中被强行结束，它可能长期停在这个状态。本课不自动接管，不保证任意故障下外部操作只执行一次。后续会增加取消与中断恢复。

**个人项目**　给门店交接稿拟一条请求键，区分原样重试、换顺序、换成员和真正的新提交。写下每次预期的任务数、私稿数和调用次数。用[测试](../../test/tasks.test.ts)里的 PAY 样本对照。[参考答案](answer.md) 下一课让用户在页面选择资料和重开私稿。
