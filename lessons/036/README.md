# 036　区分当前对话、长期偏好和项目事实

林说：“这一次先看风险。”第二天他又说：“以后这个项目都先写风险。”紧接着，他提到“测试组答应 22 日交样”。这三句话出自同一个人。你会把哪几句留给下周的周报？

如果把整段聊天长期放进提示词，陈下次看到什么？纪要已更正时，哪一天才算数？本课把三个问题交给三个不同的地方处理。

| 问题 | 存在哪里 | 什么时候读取 |
|---|---|---|
| 这一份怎么排 | 当前调用的 once 参数 | 只对这次任务生效 |
| 林在 PAY 的通常偏好 | preferences.sqlite 的 report_order | 这位用户在同一项目、这次没另外指定时 |
| 谁应在什么时候交样 | 已授权纪要的当前版本 | 每次生成前回查，交付时复核 |

[013](../013/README.md) 的短期消息还能帮助理解“那一张呢”。这里“这一次”的期限更短，同一段对话里的下一项任务也不继承。至于如何查列表、复核阻塞详情，沿用 [023 的周报 Skill](../023/README.md)。成员不能靠保存一条偏好改变工具权限。

## 先做一次不保存的试验

从完整 ZIP 解压到空目录，使用 Node 24 和 [006](../006/README.md)、[031](../031/README.md) 的本地资源。在根目录执行。init 从 [028](../028/README.md) 的原件等资料建立 [035](../035/README.md) 的初始索引。这里故意不执行更正和撤权。

```sh
npm ci
npm ci --prefix encoder --ignore-scripts
npm run encoder:prepare
npm run models:prepare
npm run revise -- init
npm run memory -- once
npm run memory -- show 林 PAY
```

once 启动一次本机服务，连续生成两份周报。第一份把 risk 传给本次任务，标题后应紧接“阻塞编号：PAY-103”。第二份没有这个参数，标题后是“完成数：2”。换个进程执行 show 仍应看到“默认”和 total。找不到之前的要求正是我们希望的结果。

## 把偏好写成一条能检查的记录

打开[存取代码](../../src/preferences.ts)。SQLite 的复合主键允许林在两个项目中各有一条记录，也允许两个人在同一项目各选一种顺序。若只用 user 作主键，林在 OPS 写入的记录会覆盖 PAY。若只用 project，林会覆盖陈。给自己画一个两行两列的表，把没存过的格子留空。

```sql
INSERT INTO report_order(user,project,first) VALUES(?,?,?)
ON CONFLICT(user,project) DO UPDATE SET first=excluded.first
```

三个问号代表调用时绑定的值。命中同一对键时，只替换 first，excluded.first 是本次准备写入的新值。只接受 risk（阻塞段优先）或 total（完成数优先）。命令的最后一个参数必须恰好是“确认”。表里没有负责人或日期列，也不会保存原对话。

```sh
npm run memory -- save 林 PAY risk 确认
npm run memory -- compare
npm run memory -- show 林 PAY
node lessons/036/check.ts
```

save 结束时关闭数据库，compare 是新进程。打开 .local/order-compare.json，按下面顺序逐项核对。最后一次 show 仍然是 risk。

| 身份与项目 | 本次要求 | 实际采用 | 标题后第一行 |
|---|---|---|---|
| 林 · PAY | 无 | 已保存 | 阻塞编号：PAY-103 |
| 陈 · PAY | 无 | 默认 | 完成数：2 |
| 林 · OPS | 无 | 默认 | 完成数：1 |
| 林 · PAY | total | 本次 | 完成数：2 |

`ORDER PASS 6` 对应 once 的两份与 compare 的四份。该[验收程序](check.ts)逐份检查身份、项目和实际顺序。对于 PAY，还会用 M1 后的编号查当前文件、页码和原文，再把同一批周报的行排序比较。这里排序只是为了验证一行都没丢，不会改变读者看到的周报。

## 为什么放在渲染阶段

读[生成入口](../../src/personalized.ts)。先验证教学身份和项目，解析偏好，然后才决定调用哪种数据源。林、陈是虚构本机成员，PAY 共用只读工具账号和团队资料。林还可查看单独的 [OPS 样本](ops.json)，由 001 的统计函数生成对照报告，不调用 PAY 工具或模型。陈没有 OPS 权限。命令行传入名字便于演练，不具备登录认证能力。

```ts
const [title,total,...risk] = verified.split('\n')
```

在当前格式中，阻塞详情、责任人、期限、脚注和原文位置都在第二行之后。先验证标题、统计和阻塞行，再整体移动 risk，避免把引文落下。这一偏好不需要模型理解，因此没有把名字和偏好追加进生成提示。若周报改为多节或增加独立的结论段，应改为移动结构化区块，本例只处理当前模板。


## 主动试错

```sh
npm run memory -- save 林 PAY total 取消
npm run memory -- save 林 PAY 测试组 确认
npm run memory -- show 陈 OPS
npm run memory -- show 林 PAY
node --test test/preferences.test.ts
npm test
npm run pay -- --ticket PAY-103
npm run demo -- --model mock
```

前三条预期分别以“需要明确确认，未保存”“顺序只能是 risk 或 total”“没有这个演练身份或项目的访问权”失败。请逐条输入。第四条仍为 risk。若第一次运行 once 就显示已保存，说明沿用了旧偏好库。用新解压目录复验，保留自己的旧数据。索引不存在时先运行 init。模型启动失败按 [006](../006/README.md) 用 doctor 检查本地资源和端口。

[测试](../../test/preferences.test.ts)还在同一个人保留 risk 时撤掉纪要，用 030 录制原答检验程序。段落仍排在前面，日期和责任人均变成未核实。若在实际演练库执行 035 的 revoke 后再运行 compare，也应该得到未核实。此时有引文版 check 会失败，不能用之前的旧位置冒充通过。

## 一次实测与验收

本机沿用已发布第二版更正的实验库，五份 PAY 周报均引用 amended.md 第 2 页的验证组、12 月 26 日前。全新目录只执行 init 时应看到 minutes.pdf 第 2 页的测试组、12 月 22 日前。两种情况下，顺序表中都只须一条 risk。无论如何都不要把这两个日期写进偏好。

Windows x64、i5-10400、32 GB、Node 24.21.0。CPU 编码器和生成配置沿用 [035](../035/README.md)，本机 Qwen 使用 006 的 1.5B Q4_K_M、内置模板、2048 窗口和 4 线程。once 和 compare 的就绪分别为 2225、1952 ms。五次 PAY 从读工单至交付耗时依次 6044、3218、5584、2858、2888 ms。OPS 本地统计四舍五入为 0 ms。实际验收为最终顺序与证据一致，未对模型原答新增评分。130 项测试通过。模拟周报和真实工具单独回归。外连在应用层限制，付费 API 费用 0。未测整机断网、峰值、8 GB、真人与生产。

**迁移练习**　设计两位客服的交接班流程。把“这张先写风险”“以后先写风险”“已退款”逐条分到合适的范围。换人和撤权后各保留什么？若不需要长期记忆，给出一例反证。[参考答案](answer.md) 下一课让模型从自然语言提出可撤销的候选。
