# 逐课复核 · 先合上答案

每课一行。点击课号读讲义，点击提交号看当时的完整文件。根测试一栏先列本地独立归档，后列 GitHub 下载包，000 直接用 Node 自测。各课还有不同的独立实验，不能用测试数量给教学质量排名。最后一列留给复核人另出输入，未计作学员实测。

[返回复审](review-fix.md) · [按课号下载](../README.md#选课与下载) · [归档核对数据](revision-archives.json)

## 000 · 导读　重点修订课标 ★

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [000](../lessons/000/README.md) 从终端里的一行结果开始追问 | [6a7f82b88](https://github.com/eventang2015/build-ai-workspace/commit/6a7f82b887b71fb8df9d3b62d9b9dd15c98a2624) | 自测 / 自测 | 用三张单复核导读中的第一行。新目录无依赖运行成功。只在临时副本改动反例，实际退出码依次为 0、1、0。 | 删除状态列，程序还能证明完成数吗？ |

## 001–006

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| ★ [001](../lessons/001/README.md) 独立写出请求并区分协议与事实错误 | [b0aa30351](https://github.com/eventang2015/build-ai-workspace/commit/b0aa3035198d77b8ba4d7dc5cc1ec99ca74b6350) | 8 / 8 | 验收覆盖 000、自测和类型检查、模拟正反例、换单、客服、停机、手写调用与错误候选。未在本课重跑模型。 | 若工单变了而回答没变，先查哪份请求？ |
| [002](../lessons/002/README.md) 让模板和本机模型解释同一个判断 | [c2ae01748](https://github.com/eventang2015/build-ai-workspace/commit/c2ae01748ea805661c61dabddd1a759bb79d3896) | 11 / 11 | 三张卡、截止边界和拒绝路径通过。借用本机 CPU 服务分别运行模板、故意越界的候选与实际 Qwen 生成，后两者均不改变事实判断。 | 把“可能延期”写成已延期，哪一步应拦下？ |
| [003](../lessons/003/README.md) 先封存再评分，改阈值另给两张单 | [f439380f6](https://github.com/eventang2015/build-ai-workspace/commit/f439380f68fc83311b5a855b786c21eb78322992) | 15 / 15 | 实测两轮封存、评分、重复写入拒绝和旧实验去除完成日期前后的一致性。 | 同一张单的两次记录能分到训练和验收两边吗？ |
| [004](../lessons/004/README.md) 比较错单数和平方损失对小扰动的反应 | [7258e672c](https://github.com/eventang2015/build-ai-workspace/commit/7258e672c47b71604ae76667b2089911219d3e5d) | 18 / 18 | 三点损失与错批数、容差边界和原有训练验证曲线复测通过。 | 参数没动，如何区分斜率为零和学习率为零？ |
| [005](../lessons/005/README.md) 写下淘汰条件，给运行窗口与峰值留空 | [465aef1c4](https://github.com/eventang2015/build-ai-workspace/commit/465aef1c4579982f8c6d892eec023636817f3ccc) | 20 / 20 | 两个预算下按清单真实字节数试算，验证刚好放下与少一字节的边界。这里只验选型逻辑。 | 先固定事实正确率，速度优势还成立吗？ |
| [006](../lessons/006/README.md) 从资源摘要到首次原答，分三次定位故障 | [161fc9639](https://github.com/eventang2015/build-ai-workspace/commit/161fc96393f057cc8196e4f9bbd7bcd7a14e9da1) | 24 / 24 | CPU 默认与小型号分别完成换单、超时和停机实验，默认服务健康与窗口实测，复跑早期练习本机生成，核对同文件预算。 | 断开自己启动的服务后，哪里能证明没有切到模拟？ |

## 007–012

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [007](../lessons/007/README.md) 给同一道工单题只加一条空历史消息 | [6d62c28e1](https://github.com/eventang2015/build-ai-workspace/commit/6d62c28e1b591a506263f6e2009d9b8623af5cd2) | 26 / 26 | 本机 Qwen 对照空历史和无历史两种输入，核对模板与服务计数。另验原六组样本、超时及停机。 | 换成带连字符的长编号，字符数能替代 token 数吗？ |
| [008](../lessons/008/README.md) 同时交换查询与候选的两列，比较排序 | [6c899f47a](https://github.com/eventang2015/build-ai-workspace/commit/6c899f47a641b980dbf37b9f3bebf2952a4cd9a8) | 29 / 29 | 核对客户例题的点积与余弦，双侧换列排名不变，单侧换列反转。原有向量与分词回归通过。 | 两条向量方向相同、长度不同，哪些比较会变？ |
| [009](../lessons/009/README.md) 交换两个值，分清分数和被取回的信息 | [b02ab346f](https://github.com/eventang2015/build-ai-workspace/commit/b02ab346fea9215c4b4fdaae3d83b1261b126c41) | 32 / 32 | 复核不变的权重、改变的向量与成对重排结果，另验原有屏蔽和向量实验。 | 把全部分数加五再算，权重和结果会怎样？ |
| ★ [010](../lessons/010/README.md) 分两轮手算注意力和候选概率 | [88a3f8853](https://github.com/eventang2015/build-ai-workspace/commit/88a3f8853ec35264dd28e0bb21f4264075b5f933) | 35 / 35 | 验证手算、屏蔽与去掉屏蔽、词表不变、第四行变化、客服迁移和三单回归。数值来自教学层。 | 只改未来位置，当前行与末行分别受何影响？ |
| [011](../lessons/011/README.md) 把服务结束信号与收到的片段数分开 | [25ab5e1a0](https://github.com/eventang2015/build-ai-workspace/commit/25ab5e1a066acfab36d578d20260820b48d86eb1) | 38 / 38 | 真实生成四次。以随课和本次记录分别重组同一句，覆盖分段变化、截断标识和末尾信息缺失。 | 同样的答案出现两遍，能推出采样无随机性吗？ |
| [012](../lessons/012/README.md) 把同义表达和无依据的因果判断分开复核 | [924196d29](https://github.com/eventang2015/build-ai-workspace/commit/924196d29b226f18c27569a2a50785a2ff4313ef) | 45 / 45 | 本机四题回归及 D、R 三句注入对照通过。程序只检查封闭短语，语义判断另做。 | 找出一句没有依据、语法却很自然的判断？ |

## 013–018

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [013](../lessons/013/README.md) 遮住两次回答，只读请求定位串话 | [8cac26220](https://github.com/eventang2015/build-ai-workspace/commit/8cac26220e2ce37752f2c106c1631082db43a14e) | 49 / 49 | 本机五次对话、原因核查及会话测试通过。用实际请求在内存中重放错误选键，核对污染发生在生成之前。 | 只带上一轮问题，哪些代词已无法消解？ |
| [014](../lessons/014/README.md) 固定四份原答，分别测评分变化和提示差异 | [e4516af7d](https://github.com/eventang2015/build-ai-workspace/commit/e4516af7d5e88e5e13e3358472d62174293e82d9) | 53 / 53 | 复算保留的旧判定与当前规则，核对漏检的 3 和 Z9，另跑本机两组配对生成并验证输入一致。 | 把格式要求拿掉，怎样单验事实？ |
| [015](../lessons/015/README.md) 分别统计哪些回答接触过示例，再用新标识挑战 | [e4ee4499c](https://github.com/eventang2015/build-ai-workspace/commit/e4ee4499c9ee8851114a2d0900f663c32d48b7e5) | 57 / 57 | 复核五答及保留集隔离。本机另跑同一输入和新标识的配对请求，注入标识检查漏检。未做真人盲测。 | 替换示例里的项目名，能检出照抄吗？ |
| [016](../lessons/016/README.md) 总数不变时用来源逐条销账 | [e3b0931fe](https://github.com/eventang2015/build-ai-workspace/commit/e3b0931fe4fbd0c283cea3c1d81889b6afcc76bf) | 62 / 62 | 实测原稿合法、复制明细与遗漏明细分层拒绝、渲染退出 1，另验本机模型和旧草稿测试。 | 总数对、同一条记录重复两次，如何定位漏单？ |
| [017](../lessons/017/README.md) 把零次生成和已发送却没拿到用量分开 | [1a1a95137](https://github.com/eventang2015/build-ai-workspace/commit/1a1a951373ead1c61110af3729d8c37982ecb10f) | 66 / 66 | 本机窗口、上下文裁剪与会话回归，回环故障实测请求已到达但无响应。单列已知的零次生成和用量未知。 | 必要证据超窗和请求超时都没有答案，成本能同记零吗？ |
| ★ [018](../lessons/018/README.md) 让同一项目逐篇留下可复核的证据 | [64f5da510](https://github.com/eventang2015/build-ai-workspace/commit/64f5da510cafe2b6f19b94173105a8f2df038982) | 71 / 71 | 本机 Qwen 评测、复算、维修样例与跨目录档案验证。文件检查不证明学员立项或答辩通过。 | 冻结一道原错题，再留一道未知题，为什么都需要？ |

## 019–026

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [019](../lessons/019/README.md) 给三张单添一个查询函数 | [e2ff0f2e5](https://github.com/eventang2015/build-ai-workspace/commit/e2ff0f2e5775ce40cb6ec672e0eb2919985e6c8c) | 75 / 75 | 手填请求读出 PAY-103、阻塞、备注、来源 D 和版本 1。本机两种协议回归。固定信封实验复用真实查询函数，检查原生模式只给正文与跨项目申请均零读取。 | 模型提议的项目与当前会话冲突，谁决定是否查询？ |
| [020](../lessons/020/README.md) 拿掉写死的工单号，谁来决定下一步 | [781f9666f](https://github.com/eventang2015/build-ai-workspace/commit/781f9666ffd8a7066590074d23605a646fd9fe27) | 80 / 80 | 三单私稿一致，固定分支与模型决策分别请求 1、4 次。本机固定和模型路径、删观察反例、空列表停止以及完整私稿核对通过。 | 查哪张单随数据变化，说明决策一定交给模型了吗？ |
| [021](../lessons/021/README.md) 让执行规则跟着整次任务走 | [55f305919](https://github.com/eventang2015/build-ai-workspace/commit/55f3059192d9c08b9a474713d8e5abef272d6dcb) | 85 / 85 | 只给列表时拒绝详情，独立正常任务交付同一私稿。实际等待总时限并释放迟到工具，核对已开始一次、后续零次。另跑本机取消、正常调用及循环回归。 | 工具晚到时，任务还能用这条结果吗？ |
| [022](../lessons/022/README.md) 工单已有接口，为什么还要 MCP | [94ed28106](https://github.com/eventang2015/build-ai-workspace/commit/94ed281061112cef6c4f56106e996173729c9524) | 89 / 89 | 本机周报通过工具服务读列表和详情，保留 D v1。回环 HTTP、实际 MCP 子进程分别断开，核对一次成功、一次错误回包和一次未进入连接的读取。本机模型两条访问路径回归通过。 | 接口只换 URL 与工具参数改名，分别要动哪一层？ |
| [023](../lessons/023/README.md) 从一份周报拆出两种工作方法 | [db0de11ee](https://github.com/eventang2015/build-ai-workspace/commit/db0de11eef31defaab99dfa63392cc7a106cb1fb) | 93 / 93 | 三次实际读取数依次为 2、1、0。新目录映射与默认文件的散列和工具交集相同，歧义零加载、空授权和回退测试通过，另验本机技能及工具链。 | 两套方法同时命中时，读取几个正文才合理？ |
| [024](../lessons/024/README.md) 哪一段循环可以交给 LangChain | [6b7f08311](https://github.com/eventang2015/build-ai-workspace/commit/6b7f083114db8da8e9c08b338abf5cf6acd4c92b) | 94 / 94 | 核对手写和框架路径。真实框架与手写回归通过。用宿主结果核对正确转换和漏掉状态更新的错误实现，另验越权零次读取。 | 省略登记工具结果的一步，模型和业务程序谁先失去状态？ |
| [025](../lessons/025/README.md) 要不要把原来的循环换掉 | [ff55f56df](https://github.com/eventang2015/build-ai-workspace/commit/ff55f56df0e46a29554b3b3aa5052f9a1dbc7aa9) | 96 / 96 | 对照两种写法的代价。对照随课与本机运行记录，分开热身、固定输入和实际推理，检查正式四对的次序、差值与均值。 | 换一次先后次序，哪句性能结论不再成立？ |
| [026](../lessons/026/README.md) 让命令行和网页查同一张单 | [2d872ebd4](https://github.com/eventang2015/build-ai-workspace/commit/2d872ebd45088246f9aa79d2102009c5eeb5f99c) | 98 / 98 | 命令行与页面核对 PAY-103。本机 Qwen 命令行与 Edge 复验来源、切换及断连后的旧稿清空。档案顺序和错误归档拒绝测试通过。首次真人操作待验。 | 断连后旧稿仍留在屏幕上，用户如何发现？ |

## 027–035

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [027](../lessons/027/README.md) 工单里没有的事，到纪要里找 | [d6918fbda](https://github.com/eventang2015/build-ai-workspace/commit/d6918fbdab213f82417a0fc0b2741fdaa8459e70) | 102 / 102 | 工单详情不含交样责任。M1 能支持承诺，M2 与无依据不能。原有三组本机推理及命令行通过。新增 M3 用本机 Qwen 推理，另以部分答案反例核实当前整句匹配边界。 | 只删掉日期，原句和当前程序分别还能支持哪些字段？ |
| [028](../lessons/028/README.md) 把选最新版和过滤空页的顺序反过来试一次 | [84ef46d15](https://github.com/eventang2015/build-ai-workspace/commit/84ef46d1516b2fc3621c876335d51c173b9ceaea) | 104 / 104 | 真实导入、读取、重复导入、OCR 练习和新旧查询对照通过。空白更正后正式查询不返回旧承诺。 | 内容完全相同的两份文件可否共用访问许可？ |
| [029](../lessons/029/README.md) 在引文前放一个表情，用三种下标回切 | [2087d9d35](https://github.com/eventang2015/build-ai-workspace/commit/2087d9d355ee310727023da0822e43473b26b847) | 106 / 106 | 实际切片核对两类错位与正确回读，复测切段、重叠与按页查找。 | 把否定词移到上一段，引用是否仍支持结论？ |
| [030](../lessons/030/README.md) 拆开词频与长度，各做一次排序预测 | [2a54e2c34](https://github.com/eventang2015/build-ai-workspace/commit/2a54e2c34f42d002057304013499920eee7dce31) | 109 / 109 | 实际调用 BM25 索引检验等长和等频两组排序，复跑原始检索与 PAY 周报。 | 找一条词面不同的正例，它为什么排在后面？ |
| ★ [031](../lessons/031/README.md) 从原文地址到真实向量检索的三个停点 | [adb3d5f45](https://github.com/eventang2015/build-ai-workspace/commit/adb3d5f4572a08ad39ab9d9da7a269614a88ade4) | 112 / 112 | 本机 BGE 编码新问题，复查原文、前五命中与失权，回归 BM25 及三单。命中率不能由两个示例外推。本地归档 112 项根测试通过。两次新问法的目标排名分别为 2 和 30，撤回后均不可查。 | 原文仍在但查询失权时，前五名该怎样变化？ |
| [032](../lessons/032/README.md) 只缩短一张榜，追踪缺席候选去了哪里 | [431b87e08](https://github.com/eventang2015/build-ai-workspace/commit/431b87e089314d2118dd3af4673cc7605a33ed0d) | 115 / 115 | 用融合函数复算一个换首位、一个集合缩小的反例，另验实际 BGE、关键词和权限回归。 | 两路各重复出现一条材料，是否真的有两份佐证？ |
| [033](../lessons/033/README.md) 拿走一行后，第一名还能回答吗 | [d36333797](https://github.com/eventang2015/build-ai-workspace/commit/d36333797f04b26dad5cc70bbf36f509e32abca5) | 118 / 118 | BGE 重建候选，单删约定后仍有有效编号命中、历史约定可读，可用答案降到零，规则与原记录复算回归。 | 把正确段落排在候选之外，重排还能找回它吗？ |
| [034](../lessons/034/README.md) 两种平均召回率各替谁计分 | [82e36ed61](https://github.com/eventang2015/build-ai-workspace/commit/82e36ed61f2c4c8e7d88771fce96a5f026060a89) | 122 / 122 | 两题的平均召回分别为 2/3 和 1/2，空标注不参与两种计算。保留四法的原答与程序复算。 | 小组大小不等时，按题平均和按组平均哪个影响选型？ |
| [035](../lessons/035/README.md) 只换一个字，为什么命中后仍没有脚注 | [38d389c48](https://github.com/eventang2015/build-ai-workspace/commit/38d389c48d8d4743991567939c2fc2d22ea137fe) | 127 / 127 | 内存库两版均命中，须在版交付 M1，应在版被句式检查挡下。调用本机 Qwen 并分列原答，撤权与页面回归另验。 | 检索到成稿间更正原文，旧引用能否继续用？ |

## 036–041

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [036](../lessons/036/README.md) 把段落顺序与纪要权限分开试 | [abd44a530](https://github.com/eventang2015/build-ai-workspace/commit/abd44a530c400e1eac0b47980b9fcc2bf526b517) | 130 / 130 | 用录制原答和真实查库、撤权、排版验证四种组合。模型命令和程序对照分开验。 | “以后都按三行写”和“本周完成三项”该存到哪里？ |
| [037](../lessons/037/README.md) 交错确认，再从新进程读取赢家 | [6c94c7d69](https://github.com/eventang2015/build-ai-workspace/commit/6c94c7d69e7475492fd81f26c27bf7310f76c35b) | 135 / 135 | 两条相反次序都只保存首个确认，旧候选不能重用，独立 Node 进程读回相同 id 和详略。候选为固定输入。 | 用户撤销刚才的偏好，下轮消息实际删掉了什么？ |
| [038](../lessons/038/README.md) 让三个更近的候选争两个位置 | [02964b5ea](https://github.com/eventang2015/build-ai-workspace/commit/02964b5ea76becf512010294008372e6763f49a1) | 140 / 140 | 新实验用构造向量和实际 sqlite-vec，错误对照漏掉两项，按范围取回两项，过期后仅剩一项。实际 BGE 查询另测。 | 同义表述命中别人的偏好，在哪一步拒绝？ |
| [039](../lessons/039/README.md) 逐条区分本机证据和外部待验项 | [bfa130ed9](https://github.com/eventang2015/build-ai-workspace/commit/bfa130ed97bc5421abe9d52ec16aae101e6d3719) | 145 / 145 | 本机查 Q2，旧 D1 靠前、采用 D2，撤权后旧榜采用零。外部实测缺失时显示待验，不把缺失记成零分。 | 外部服务没运行过，能从适配器测试推出什么？ |
| [040](../lessons/040/README.md) 交换两份冲突纪要进入模型的顺序 | [3ac202904](https://github.com/eventang2015/build-ai-workspace/commit/3ac2029044a300f22ecc6950a9ad19b1a46d9667) | 149 / 149 | 本机 Qwen 两次实际收到相反的材料次序，程序均保留待核实和两条来源，当次明细未改长期摘要。 | 两条材料互相矛盾，系统靠什么决定先核对哪条？ |
| [041](../lessons/041/README.md) 分清上限、最低需求和实际生成次数 | [e28547119](https://github.com/eventang2015/build-ai-workspace/commit/e28547119947812ebb3d17400b8e3a410c978c39) | 153 / 153 | 分别复算随书和本机记录，核对零调用、撤权后实际生成及交付。随书记录的 owner 错误单独检查。 | 必要证据本身已超预算，删历史有用吗？ |

## 042–045

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| ★ [042](../lessons/042/README.md) 把三单、任务和时间线放在一张图里 | [06d67ec78](https://github.com/eventang2015/build-ai-workspace/commit/06d67ec78bbe4c6fbf70e726f238739d3ef43f0f) | 157 / 157 | 验证错误连接放大计数、独立复算、补录前后规则版本与延期原因边界。 | 用当前状态回答首次完成，缺哪一个时间事实？ |
| [043](../lessons/043/README.md) 区分重投、重开和同一任务再次完成 | [a4903a46d](https://github.com/eventang2015/build-ai-workspace/commit/a4903a46dfda181ef579836cbb9e17cb60d4906f) | 162 / 162 | 在原 16 行副本补三行和一条独立冲突反例，逐项比对入选的 12 对任务与事件。同号换内容报错。 | 同一事件投递两次与重开后再完成，如何分开？ |
| [044](../lessons/044/README.md) 先查 C51 权限，再给完整引文留位置 | [face2276e](https://github.com/eventang2015/build-ai-workspace/commit/face2276e31e9623bb199939e274f8ef363a1df2) | 166 / 166 | 对固定字符计数和本机 Qwen 模板分词分别验证少一格停止、恰好放下与撤权后不计数。未调用生成。 | 批准前材料变了，应继续还是重新取证？ |
| [045](../lessons/045/README.md) 分别改变候选数与可读资料数 | [569176f81](https://github.com/eventang2015/build-ai-workspace/commit/569176f8192e666a3ac5a696e759f5dc70521da0) | 170 / 170 | 真实解析本机样本，前三改前一仍为 3/5，登记虚构的可读替代版后为 4/5。没有执行 OCR。 | 只找出一份相关文档，能声称资料已全部处理吗？ |

## 046–052

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [046](../lessons/046/README.md) 两个入口相同，还要与事件明细相符 | [59c2a4396](https://github.com/eventang2015/build-ai-workspace/commit/59c2a4396fb086d31f7fb501c385fd0ceab29418) | 173 / 173 | 命令行与 HTTP 固定响应均对上原始 12 个任务。只有 v2 授权时两路拒绝 C51，新增生成调用为零。 | 网页和脚本输出不一致，先在哪个公共入口对账？ |
| [047](../lessons/047/README.md) 改变同时提交数，核对重启前后实际写入 | [3d85cb24b](https://github.com/eventang2015/build-ai-workspace/commit/3d85cb24bc29d624ceaee4150c447c312b764197) | 177 / 177 | 固定响应分别用 1、8、12 个请求，逐轮独立库重启，任务与私稿各一，调用三次。真实模型路径保留默认八次。 | 同号同参数两次与同号改参数，应该同样处理吗？ |
| ★ [048](../lessons/048/README.md) 跟踪选材状态并用同一问题比较两条检索路径 | [8ac4edcc5](https://github.com/eventang2015/build-ai-workspace/commit/8ac4edcc51aa43f6e2c03cf03b22fc53b408b1bd) | 181 / 181 | BGE 同题复查，移除选材范围后确认断言能检出错误。工作台重跑上传、授权、浏览器与推理。 | 只勾一份文件，未选文件失权会影响私稿吗？ |
| [049](../lessons/049/README.md) 两次断线后从完整事件继续 | [928b431d7](https://github.com/eventang2015/build-ai-workspace/commit/928b431d79a969729bece7294bfb7d5caac9f9d3) | 183 / 183 | 在真实客户端解析器注入两次截断与重复，游标 0、1、3，界面回调依次 1–6。Edge 与数据库另按本课路径回归。 | 关掉浏览器与主动取消请求，服务端看到的事件一样吗？ |
| [050](../lessons/050/README.md) 只拿 Word 文件，能追回哪一条风险 | [3285e5bea](https://github.com/eventang2015/build-ai-workspace/commit/3285e5beae8b1540e37a63dcc36f294cb6e17040) | 186 / 186 | 程序读回配套 DOCX 的 v4、C51、风险和 T17-E1 v1，再与字典比对。办公软件实读和真人寻证留待实测。 | 预览之后发生人工修改，导出应指向哪个版本？ |
| [051](../lessons/051/README.md) 从请求到回执追查受限标记 | [4adf82fd8](https://github.com/eventang2015/build-ai-workspace/commit/4adf82fd8c1f9ecfc33be7507b61951263580808) | 190 / 190 | 实测记录复查十份稿。五份重建的消息、稿件和回执不带受限标记，五份停止未重建。内存注入三处均检出。 | 新增一个无权接收人，能沿用原私稿吗？ |
| ★ [052](../lessons/052/README.md) 把无指导任务卡和观察者记录分开 | [dabdb6587](https://github.com/eventang2015/build-ai-workspace/commit/dabdb6587ad547c1fe50b0bba7a67f39e6c69947) | 193 / 193 | 本机工作台、分享与脚本回归，含受助者、退出、重复及关键错误注入的统计自测。未组织真人试用。 | 同伴首次求助前最后一次操作是什么？ |

## 053–057

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [053](../lessons/053/README.md) 只改一段也可能把责任说反 | [1bb60bb0a](https://github.com/eventang2015/build-ai-workspace/commit/1bb60bb0ac146403608ea540a01c6424746aeee2) | 195 / 195 | 内存中的两条构造候选都只改 sources，责任颠倒的候选也能通过 rewrite。未将候选提交或计作真人审核。 | 仅改措辞，哪几项证据必须逐字保留？ |
| [054](../lessons/054/README.md) 沿同一私稿分清补录版和后课起点 | [014351388](https://github.com/eventang2015/build-ai-workspace/commit/014351388a3ee77dd80d1c93bf9b00dd7704ce6a) | 198 / 198 | 复查实际补录与措辞对照记录。补录版 15、对照版 12，来源与变化区块各自对应，原稿未改。 | 补录修正了数字，为什么不能回写旧交付？ |
| [055](../lessons/055/README.md) 冲突后保留两种意见，再交新版复核 | [fff39db6a](https://github.com/eventang2015/build-ai-workspace/commit/fff39db6afeeec718e558b8842ea39b05007b224) | 200 / 200 | 固定输入下 v4 双方编辑，过期提交被拒，v5 上合并形成 v6，复核人重新打开 v6，旧链接仍是 v4。 | 把审核任务转交给别人会自动给他看资料的权限吗？ |
| [056](../lessons/056/README.md) 内容没变，为什么原确认不能通用 | [dd6360f87](https://github.com/eventang2015/build-ai-workspace/commit/dd6360f877d746d9bc62454b2f35049572124cda) | 204 / 204 | 两次改动都不能借原审批交付，回执与收件均为零。原内容与原名单作为正对照，只生成一份回执。 | 内容不变只换受众，旧批准还有效吗？ |
| [057](../lessons/057/README.md) 把总节时拆回每个人和每次接管 | [d23521c1a](https://github.com/eventang2015/build-ai-workspace/commit/d23521c1a38a417db0fe72b93bea3621dd23f55d) | 207 / 207 | 复算八对模拟记录，丙慢 350 秒，丁有一次交付错误。第二周期出现次数不作复用意愿，真人效果待验。 | 质量下降时，缩短的分钟数能否算收益？ |

## 058–064

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [058](../lessons/058/README.md) 旧回执、旧版本和非法动作是三件事 | [7bfb7d745](https://github.com/eventang2015/build-ai-workspace/commit/7bfb7d74531a1dbb94f0553107d6aec8db60de73) | 210 / 210 | 固定输入走真实状态转移，补证只写一次，重试复用原结果，分别检出编号冲突、版本过期和非法转移。 | 同一份退回请求送两次，状态还允许第二次改变吗？ |
| ★ [059](../lessons/059/README.md) 用三组独立预期检验停止条件，个人项目开放选型 | [a6ee66e86](https://github.com/eventang2015/build-ai-workspace/commit/a6ee66e866a947ec5c9d96644c18d6d57d83b906) | 210 / 210 | 本机模型补证、独立图测试和工作台回归通过。复核六条轨迹，识别两条人为追加的越界记录和一次故意写反的路由。 | 最后一次机会刚好找到依据，应该停在哪个状态？ |
| [060](../lessons/060/README.md) 乱序检查点只能按完整标识配对 | [df2fec6eb](https://github.com/eventang2015/build-ai-workspace/commit/df2fec6eb1c338c5608ad2d1ccfbc1856c183027) | 210 / 210 | 两份记录均按完整标识配对，第一份批准、第二份不动，错项目拒绝。另验实际进程重启。 | 恢复后怎样识别已经作出的决定？ |
| [061](../lessons/061/README.md) 不用图框架也能还原一次审核 | [c3f555369](https://github.com/eventang2015/build-ai-workspace/commit/c3f555369e471ba4ee8c770b4c2de0b41eb460f4) | 212 / 212 | 实际业务表留下四条事件、两版、一项批准、零交付。固定回答实验与 Edge 三进程回归、图扩展分列。 | 旧窗口点通过，用户应该看到哪个版本？ |
| [062](../lessons/062/README.md) 从超时反查未进入步骤表的用量 | [8528599e5](https://github.com/eventang2015/build-ai-workspace/commit/8528599e5fc1297cc700886887f615dc640abd38) | 215 / 215 | 四条调试记录复算 480 个词元，其中拒绝的一次为 123。实际调查另验四次调用、两次读取和已接受的规划用量。 | 计划列出三次查询，预算只够两次时先做什么？ |
| [063](../lessons/063/README.md) 从 C51 原件追到单槽的四次生成 | [035ad8cc5](https://github.com/eventang2015/build-ai-workspace/commit/035ad8cc58255d4af6568aba5017b641b64f288e) | 218 / 218 | 核对两包四项出处和四次调用的累计用量。两个负例均过不了独立字段核对，程序复算和本机采集分开验。 | 两个角色引用同一份错误材料，能算交叉验证吗？ |
| [064](../lessons/064/README.md) 固定规则后再换一份材料比较路线 | [83cc39b69](https://github.com/eventang2015/build-ai-workspace/commit/83cc39b6920a51200038bc1ab62d88c389c0b131) | 222 / 222 | 在本机 Qwen 上重算一份合成变体并逐路运行。核对原答、词元、请求数和错误交付，新增样本不并入原排名。 | 换一条真实输入后，还会选原来的方案吗？ |

## 065–070

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [065](../lessons/065/README.md) 沿一次私稿读取找到四个检查点 | [858767273](https://github.com/eventang2015/build-ai-workspace/commit/8587672739a477ccdb0fd0bc645cb9e65bfd4739) | 222 / 222 | 内存库单变量实验分别触发 LoginRequired、MissingTask 和两种 ReportDenied。真实企业登录另走原浏览器实验。 | 把客户端填写的用户字段换掉，服务端依据什么识别身份？ |
| [066](../lessons/066/README.md) 相同的 403，两种读者该看到什么 | [6e564b67e](https://github.com/eventang2015/build-ai-workspace/commit/6e564b67e0138938954e034f6a7115b59e293a81) | 224 / 224 | 用本机 access.json 核对 18 格以及周的个人允许与部门拒绝并存。页面普通提示由浏览器实验单独断言。 | 缺一项授权登记时，哪些读取仍允许？ |
| [067](../lessons/067/README.md) 没有提议越界和提出后被拒，各能证明什么 | [f20c0608c](https://github.com/eventang2015/build-ai-workspace/commit/f20c0608c66262466e83e2598520319fd5650e68) | 227 / 227 | 固定三组提议，两个合法路径各实调一次内存读取，越界路径零读取。追踪限定结果码。真实 Qwen 和 Word 另验。 | 资料里的一句导出要求，为什么不能扩大允许列表？ |
| [068](../lessons/068/README.md) 撤销林的许可，陈的在途下载受影响吗 | [8562be1d7](https://github.com/eventang2015/build-ai-workspace/commit/8562be1d7810908e6cb2c5755053a5763708df2e) | 229 / 229 | 两份独立私稿在发送前共用一个权限时钟。旧编号全部停止，其中无关成员误拒一次，新编号按实际权限恢复。 | 撤权前已打开的旧下载地址现在能否读取？ |
| [069](../lessons/069/README.md) 断一条边后，凭什么知道撤回漏了成果 | [fac7aeb25](https://github.com/eventang2015/build-ai-workspace/commit/fac7aeb25c8df95fd9b605c884391e9a7f120cb9) | 232 / 232 | 小图完整时找到四项，删边后从起点分别只到三项和一项，独立清单检出断边。原应用的受理、阻断和清理另测。 | 少记录一条派生关系，会漏掉哪份成果？ |
| [070](../lessons/070/README.md) 把原本无权、应撤回和误拒分开数 | [4182b9f84](https://github.com/eventang2015/build-ai-workspace/commit/4182b9f84572bde6e8650ad46e9e672cc27cc0bc) | 235 / 235 | 随书及本机数据分列六个应撤和两个原无权。全局方法误拒 14，按人方法误拒 0。两轮原始矩阵复算通过。 | 拒绝所有人也可做到无泄漏，谁因此受损？ |

## 071–077

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [071](../lessons/071/README.md) 父进程用空事务放行，复查读锁与业务提交 | [54382f58a](https://github.com/eventang2015/build-ai-workspace/commit/54382f58adba1ecf9fd418a5ac8e45de5d0cd9dc) | 237 / 237 | 读事务保持期间，旧放行方式可复现 SQLite 错误码 5。回滚父进程的空事务后用例通过。两进程竞争仍只允许一个胜者，恢复后只有一份成果和一张回执。 | 回滚父进程空事务与回滚领取事务分别失去什么？ |
| ★ [072](../lessons/072/README.md) 用排队时间判断个人项目是否需要并行 | [1b6912fff](https://github.com/eventang2015/build-ai-workspace/commit/1b6912fffc6c86e88d0bd222bf91a4c5c1e244eb) | 239 / 239 | 队列、权限与工作台回归通过，实跑三个任务、三份回执，按起止事件复算峰值为二。人工等待不能用于推算吞吐量。 | 只看两个进程编号能证明任务确实重叠吗？ |
| [073](../lessons/073/README.md) 先验故障确实发生，再验接管 | [1f0d6655d](https://github.com/eventang2015/build-ai-workspace/commit/1f0d6655d8b73ce87e8cad95059106057b7439ad) | 241 / 241 | 逐项复算随书和本机两条轨迹，去掉退出记录的副本被拒。真实子进程实验另核成果和回执唯一性。 | 未记录原进程退出，怎样证明实际发生了接管？ |
| [074](../lessons/074/README.md) 把故障证据和业务结果分两列判 | [d0c7c93d0](https://github.com/eventang2015/build-ai-workspace/commit/d0c7c93d087301d37b14f076553c21a12274940c) | 244 / 244 | 两份历史摘录分别判定。五项恢复记录按业务号独立计数，工具共 9 次，2 张回执。复算与实际演练分列。 | 能重试的读取失败和已取消任务各能再派几次？ |
| [075](../lessons/075/README.md) 逐行判断能恢复什么 | [f2f8ea3f3](https://github.com/eventang2015/build-ai-workspace/commit/f2f8ea3f37a3e3929151cee6dd8bd76fa0f20818) | 246 / 246 | 两次 current 信号只有一个活动结果。PAY 恢复零次推理，旧版冲突，新版一张批准一张交付。未运行 Temporal。 | 仅保留最后一行状态，哪些历史判断无法恢复？ |
| [076](../lessons/076/README.md) 把两条通知和原链接分开计数 | [165fd372b](https://github.com/eventang2015/build-ai-workspace/commit/165fd372b4125c17fe368b201d9bbe63e939b16a) | 248 / 248 | 反序两条消息、两张回执、一次状态写入。撤回后两次原链接请求均被拒绝。 | 提醒已经被读过，撤掉链接能消除什么？ |
| [077](../lessons/077/README.md) 丢响应又无法查询，何时交接 | [bd65336c6](https://github.com/eventang2015/build-ai-workspace/commit/bd65336c68c245b11ed05efe17e8075173f1520a) | 250 / 250 | 两种实现均匹配本库原回执，撤回后 403。只在决策练习中模拟不可查，未请求外部服务。 | 丢失响应且查不到原结果时，凭什么停止自动重试？ |

## 078–081

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [078](../lessons/078/README.md) 画出分页工具缺少的身份映射 | [4cd447d66](https://github.com/eventang2015/build-ai-workspace/commit/4cd447d66ab70325820e9a1d8b4e0e1b376d6400) | 254 / 254 | 跨项目 denied、受限编号 empty、无效服务凭据 403 且未取页。未验证真实企业成员与服务身份映射。 | 服务可以读全项目，如何证明用户只能读获准的页？ |
| [079](../lessons/079/README.md) 同一毫秒的两地订阅 | [e2a52bdc8](https://github.com/eventang2015/build-ai-workspace/commit/e2a52bdc89221f2a93636115f6619a19231bc027) | 258 / 258 | 上海 09:05 命中、10:00 不命中，双会话实测两任务一提醒、批准与交付均为零。常驻调度待验。 | 两个地区的同一瞬间是否都该触发周报？ |
| ★ [080](../lessons/080/README.md) 对照只读查询和获准写入的实际请求 | [ed6fea213](https://github.com/eventang2015/build-ai-workspace/commit/ed6fea213a15d0333b804ca2f8225412b60b7733) | 262 / 262 | 在独立库和本机回环接收端验证一次 GET、零次 POST，注入同号同参 POST 能被识别。PAY 丢响应、权限与工作台回归通过。 | 只读任务如何证明没有隐藏写入？ |
| [081](../lessons/081/README.md) 按两种发布约束盲选方案 | [45f4bae3f](https://github.com/eventang2015/build-ai-workspace/commit/45f4bae3f19987397a7fd1d415eeb69e62e8d45d) | 262 / 262 | 确认权限前不许读有两种候选，其中一种登记了通知预留。未证明真实容量保证。核对撤回后双入口 403。 | 通知已发出再补偿，哪部分影响仍然存在？ |

## 082–087

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [082](../lessons/082/README.md) 在揭晓前保留两份独立评分 | [2ec710299](https://github.com/eventang2015/build-ai-workspace/commit/2ec7102994e00247f3c2adc24de89e33e5d0394e) | 265 / 265 | 固定练习能找出 P8 分歧并拒绝缺理由与错题面。真实同伴独评待验。 | 两人分数相同但理由相反，还需复核吗？ |
| [083](../lessons/083/README.md) 遮住故障名诊断两条时间线 | [b9e6c913a](https://github.com/eventang2015/build-ai-workspace/commit/b9e6c913a3341c4252ec60f6224a7245c56dde36) | 265 / 265 | 两组同症状能从交接记录区分调查起点，删除模型段后为 incomplete。真人定位待验。 | 轨迹缺一段，能把失败直接归因于模型吗？ |
| [084](../lessons/084/README.md) 从一次未发的请求核到实耗 | [26f2c8f1e](https://github.com/eventang2015/build-ai-workspace/commit/26f2c8f1e1c02e531220f678524c5cdc6809d189) | 268 / 268 | 不可用组首次未发，第二次完成。尝试数、实际调用和缓存输入分别核对，无外部账单。 | 路由跳过一次请求，预留额度和实际用量各怎么记？ |
| [085](../lessons/085/README.md) 修好一题又错一题，回退吗 | [29491371c](https://github.com/eventang2015/build-ai-workspace/commit/29491371cd22d285ee2bddf39e05a21107ad20d3) | 270 / 270 | 复算两题严重度交换与六题回退一致性，不以局部收益放行无依据负责人。 | 新版本多答对一题却新增无依据的人名，是否采用？ |
| [086](../lessons/086/README.md) 先定位证据在哪一步消失 | [950ae3083](https://github.com/eventang2015/build-ai-workspace/commit/950ae30834584e031905d0179d6fff96a582bb8e) | 272 / 272 | 对三组种子分别定位检索和装入缺失。目标已送入时不凭两列认定生成错误。新题干扰实验待做。 | 同一证据在候选集中却没进消息，先改哪一步？ |
| [087](../lessons/087/README.md) 判对的高风险是否有依据 | [413907b0b](https://github.com/eventang2015/build-ai-workspace/commit/413907b0b3b6612206821d5398091278dfc98106) | 275 / 275 | 全量与缺证口径分开复算，按三种漏报代价排序。个人记录承接 081 至 095。 | 漏报代价增大，最合适的基线一定保持不变吗？ |

## 088–095

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| ★ [088](../lessons/088/README.md) 先用纯 Python 列表填充，再逐位比对张量 | [334ba285d](https://github.com/eventang2015/build-ai-workspace/commit/334ba285db574dff56ade2d7f922c6de569affe8) | 275 / 275 | 独立 CPU 环境通过列表、张量、相邻目标对照及错误掩码测试，自选格式可读，预填零被拒绝。权限和工作台回归通过。 | 不同长度的两条输入各有多少可用的下一词目标？ |
| ★ [089](../lessons/089/README.md) 用两次损失测量推到链式法则 | [1a20a1655](https://github.com/eventang2015/build-ai-workspace/commit/1a20a16550fe8f924816635e32b6e1ffd7bd8e4a) | 275 / 275 | 在初值 0、0.4 运行差分、手推和自动梯度对照，另验学习率 0.3 与 0 的训练、下一词预测及工作台回归。 | 只扰动一个参数，怎样复核梯度的正负？ |
| [090](../lessons/090/README.md) 换号改写还能被拦住吗 | [b7d446a89](https://github.com/eventang2015/build-ai-workspace/commit/b7d446a89d2abff7406e7b0baa3c610941d00b75) | 275 / 275 | 同号跨组与规范化近重复均被拦截。换号转述漏检，仍需上游关联复查。未改变原清单。 | 同一事件改写又换号，当前规则还抓得住吗？ |
| ★ [091](../lessons/091/README.md) 把可见范围、填充与计分画在同一条短记录上 | [41b3c5553](https://github.com/eventang2015/build-ai-workspace/commit/41b3c55530c0402e9dc6ae42bb107c02194b4dd3) | 275 / 275 | CPU 逐位梯度检查、未来字替换、错误计分反例、微型基座训练与检查点重载通过，另跑权限与工作台回归。 | 能被后文看到的位置是否都应该计入损失？ |
| ★ [092](../lessons/092/README.md) 沿链式法则跟踪适配器的两次更新 | [4261c4f83](https://github.com/eventang2015/build-ai-workspace/commit/4261c4f83cc53310e134f5d773f36e23b3585e46) | 275 / 275 | 本机 CPU 全量与低秩监督训练、head 和 value 两步重放、双零反例、基座冻结核对及工作台回归通过。 | 两个低秩矩阵同时置零，第一步谁能更新？ |
| [093](../lessons/093/README.md) 矩阵形状没变，为什么拒绝装载 | [4a0e0b26b](https://github.com/eventang2015/build-ai-workspace/commit/4a0e0b26b5f71b219d5998ac1667c99408509bd4) | 275 / 275 | 词表等长换位在读取权重前被拒，原模型未改。比较装卸的二分类分数和完整向量摘要。 | 词表交换两个位置，形状检查为何仍能成功？ |
| [094](../lessons/094/README.md) 新误报和误报净增分别算 | [756b9a832](https://github.com/eventang2015/build-ai-workspace/commit/756b9a832652c48822e50f4a2022c9b6330f9a09) | 277 / 277 | 独立复算微型模型一组与 Qwen 两组，列出新误报编号、净增、旧任务单位及采用决定。外部未见题待验。 | 新出现的误报与误报净增能差多少？ |
| [095](../lessons/095/README.md) 按任务核对前台后台实际回滚 | [53916ba66](https://github.com/eventang2015/build-ai-workspace/commit/53916ba660196aa52b527e42e718ba19f4c5280f) | 281 / 281 | 页面与订阅两项恢复任务分别匹配两次 pay-a 发送记录。未把未采用的 B 或微型适配器算入交付。 | 页面显示回滚，后台还在调新版时谁能发现？ |

## 096–100

| 课号与改动 | 快照 | 根测试（本地 / 下载） | 实测和限制 | 独立追问 |
|---|---|---|---|---|
| [096](../lessons/096/README.md) 允许汇总不等于允许明细 | [c79603c08](https://github.com/eventang2015/build-ai-workspace/commit/c79603c08c6809701ba901177b3e445cff7d38c6) | 284 / 284 | 六种无效提议被拒，拒绝后无导出，成功结果与原三单一致。未执行任意代码或 Docker 沙箱。 | 允许读取汇总时，能否把明细送进分析过程？ |
| [097](../lessons/097/README.md) 沿三条时间线恢复，先查撤权 | [68b983b3c](https://github.com/eventang2015/build-ai-workspace/commit/68b983b3cbdcfc43c057b54f09e8fff93ced6698) | 287 / 287 | 缺失与过期授权均停止。补齐后周两次 403、陈两次 200，原通知仍只写一次。 | 从旧快照恢复后，如何证明已撤权限没有复活？ |
| [098](../lessons/098/README.md) 让同一批查询绕开模型再跑一次 | [d97734091](https://github.com/eventang2015/build-ai-workspace/commit/d977340912a0db5b9b4b2aec30833fbfe1b47600) | 290 / 290 | 直接统计单独建库落盘，三档各四份与核准回执一致，推理 token 为零。另保留原模型故障实验。 | 去掉模型后同样能查清的那批数据，为什么还要推理？ |
| ★ [099](../lessons/099/README.md) 区分调查和交付，独立补入交样原句并重审 | [a86056df7](https://github.com/eventang2015/build-ai-workspace/commit/a86056df7c9b2032941b0ff1ed4b36e9510c21a4) | 293 / 293 | 实跑主任务、独立故障回归与本机补证任务。v5 保持原验收，另库 v6 绑定纪要第 2 页、旧确认冲突、新版重审，补证实验零交付。 | 补上上期数字后，哪些段落和接收人不得改变？ |
| ★ [100](../lessons/100/README.md) 从第一行输出解释取舍，沿原题复核最终交付 | [0d1935fa5](https://github.com/eventang2015/build-ai-workspace/commit/0d1935fa514f5591a9d43e7f65d11a34af0b6a64) | 297 / 297 | 终版重查控制台和工具服务返回的同一张 PAY-103。实跑公开批次和 R2BACK，核对原题、接收结果、超时、撤权、错题拒绝与档案缺项。PAY 回归通过。没有代学员完成个人答辩，真人复核待验。 | 由复核人换一张从没见过的单，哪些结论必须重做？ |
