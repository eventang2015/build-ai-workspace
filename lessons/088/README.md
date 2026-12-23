# 088　从 TypeScript 数组到 Python 张量

DEV-001 写着“退款截图已签收”，DEV-002 写着“发票核验今天到期，双方已签字。”值班助手一次要读两张交接单。你准备用一个二维数组装下这两行。第一行比第二行短，末尾补的八个空位，应该教模型也预测出来吗？

先别加载模型。今天的验收是两种语言能读出相同编号，能逐位解释哪些位置可以拿来算误差，并在送进模型前拒绝一个错误形状。工作台仍然使用 [006](../006/README.md) 的本地 Qwen。训练实验单独使用 Python，先关闭自己启动的推理实例。

## 手写编号规则

[087 的开发样本](../087/dev.jsonl) 使用 JSONL，每行是一个完整 JSON 对象。本次只取前两行的 id 和 text。先在根目录运行 `node lessons/088/array.ts`。打开[实现](array.ts)，按首次遇到的顺序给每个 Unicode 码点分配正整数。0 留给填充。第一行分到 1 至 7。第二行碰到“已”和“签”时，仍然使用 5 和 6。试着先写完第二行再对照输出。

[007](../007/README.md) 的 Qwen 分词器有自己的词表。本课为了能手算，特意采用逐字编号。这个两行词表仅供演示。换行序会改变编号，训练与预测若各自临时建表，就会把同一个数字解释成不同的符号。后面会专门处理词表冻结和未知字符。

## 从列表到张量

按[训练环境说明](../../training/README.md)准备 Windows x64 版 CPython 3.11 虚拟环境和离线包。在根目录打开 PowerShell，直接使用环境里的解释器运行模块。文件名省略 .py，模块名用点号连接目录和文件。以下命令不依赖已启动的工作台。

```powershell
$env:PYTHONUTF8 = '1'
$env:PYTHONDONTWRITEBYTECODE = '1'
$py = (Resolve-Path .local/learn/Scripts/python.exe).Path
node lessons/088/array.ts
& $py -m lessons.088.lists
```

### 先只写普通列表

第一次读 Python，先打开 [lists.py](lists.py)。`& $py` 是 PowerShell 调用指定解释器，`-m` 从当前课件根目录寻找模块。`lessons.088.lists` 对应 lessons/088/lists.py。看到找不到 lessons 时，先确认当前层能看见 training 和 lessons 两个目录。

先读 read_rows。Python 的 `for row in rows:` 靠缩进确定循环体，`row["ids"]` 取字典中的数组。`[0] * 3` 得到三个零，两个列表用加号拼接。读到 `pad` 时遮住下半屏，先补两行循环，再比较输出。

```python
width = max(len(row) for row in rows)
padded = []
for row in rows:
    padded.append(row + [0] * (width - len(row)))
```

请在纸上填两行 `[4,2]`、`[8,2,6]`。右补后第一行应为 `[4,2,0]`。依次问每个位置是不是非零，再数真值。按行得到 [2,3]，按列得到 [2,2,1]。前者告诉你每条长度，后者表示每个位置还剩几条样本。试把两行顺序对调，预测哪组计数会换位。最后在 DEV 两行中找出第一处只有一条样本有效的位置。

### 再对照张量

在 PowerShell 继续执行。第一行会重算列表，才导入 PyTorch。包括补齐的零在内，每个元素都必须吻合。先猜维度再运行，尤其注意求和时**指定的轴会被消去**。

```powershell
& $py -m lessons.088.lists --compare
& $py -m training.batch
& $py -m unittest discover -s lessons/088 -v
```

维度从 0 开始数。对 [2,15] 沿 dim=0 求和，把两行同列的数相加，留下 [15]，前七列为 2，后八列为 1。沿 dim=1 求和则留下 [2]，值为 7 和 15。两次计数加总都为 22，所以只核对总数无法发现轴写反了。可把 lists.py 中核对行长度的 dim=1 暂改成 0，确认“每行有效长度不符”，再复原。

沿 [batch.py](../../training/batch.py) 读。`first_two` 用字典的 setdefault 保留已有编号。`assemble` 把每条 Python 列表转成 PyTorch 张量。张量可以视为有形状、元素类型和所在设备的多维数据。每一维的长度组成形状。这里每个输入先是一维，分别有 7 和 15 个元素。打印的 `before [[7], [15]]` 把两行原始形状分别列出。`torch.long` 是 64 位整数，适合存编号。编号 20 没有比编号 2 大十倍的语义。

```python
vectors = [torch.tensor(row["ids"], dtype=torch.long) for row in rows]
ids = pad_sequence(vectors, batch_first=True, padding_value=0)
mask = ids.ne(0)
```

[pad_sequence](https://docs.pytorch.org/docs/stable/generated/torch.nn.utils.rnn.pad_sequence.html) 把短行右侧补齐。`batch_first=True` 让第 0 维表示同一批有几条记录，第 1 维表示每条分配了多少位置。预期 `shape [2, 15] lengths [7, 15]`。这时总共占 30 个位置，22 个有效。`ne(0)` 逐位判断是否非零，返回布尔张量。打印时把 True、False 转成 1、0 看得更清楚。沿第 1 维求和 `mask.sum(dim=1)`，留下每条记录的有效长度。

| 第 1 行 | 位置 1 至 6 | 位置 7 | 位置 8 至 15 |
|---|---|---|---|
| ids | 1 至 6 | 7 | 全为 0 |
| mask | 全为 1 | 1 | 全为 0 |

## 手算“下一词”

另拿三个词“退款 / 已 / 签收”，临时编号设为 4、2、8。批内再补一个 0。先把答案列向左挪一格。第一个位置看见“退款”需要预测“已”，第二个位置已有“退款 已”作为前文，预测“签收”。本课没有追加结束符。

| 位置 | 当前编号 x | 下一编号 y | 能否计分 |
|---|---:|---:|---|
| 1 | 4 | 2 | 能 |
| 2 | 2 | 8 | 能 |
| 3 | 8 | 0 | 不能，目标是填充 |

在 `next_pairs` 中，冒号表示取全部行，第二个切片决定列。`:-1` 去掉最后一列，`1:` 跳过第一列。按位与要求相邻两处都有效。若只检查当前编号，第三个位置就会变成“签收后应该预测填充”，给训练送去错误目标。

```python
active = mask[:, :-1] & mask[:, 1:]
return ids[:, :-1], ids[:, 1:], active
```

回到开发样本。x、y 和 active 都是两行十四列。有效对数应为 6 和 14，共 20 次预测。每一行各少一个目标，绝不能让第一行末尾预测第二行开头。active 决定哪些位置参与损失。它不负责限制注意力能看见哪一段前文。

## 故意少一列

```powershell
& $py -m training.batch --bad-mask
$LASTEXITCODE
```

预期退出非零并出现 `ValueError: 编号与掩码都必须是同形的二维张量`。观察 `validate` 在切片前检查什么。即使形状相同，填充值上写了 True 也要拒绝。再看[四项测试](test_batch.py)如何跨进程比较两种语言的输出。运行正常样本时 `.local/batch.json` 保存数组与测量值。错误运行不会生成一份新成功记录，别把上次留下的文件当成本轮通过。

## 回到 PAY

先结束训练实验，再按 [052](../052/README.md) 准备工作台的 CPU 资源与 Edge。两套环境各自测试。当前没有上传交接材料，也没有用这些编号改写 Qwen。

```sh
npm ci
npm ci --prefix encoder --ignore-scripts
npm ci --prefix workbench --registry=https://registry.npmjs.org --ignore-scripts
npm ci --prefix qa --ignore-scripts
npm run models:prepare
npm run encoder:prepare
npm test
node qa/access.mjs
node qa/product.mjs
npm run reports:check -- --fixed
npm run team:check -- --fixed
npm run brief -- --list
npm run pay -- --ticket PAY-103
npm run demo -- --model mock
```

## 实测记录

打开[张量与计时](observed.json)，把第二行的第 12、13 个编号圈出来。两种语言都读出 5、6，对应第一行已经出现的“已”和“签”。两行原始形状为 [7]、[15]，合并成 [2, 15]，第一行补了八个零。去掉最后一列的输入与跳过第一列的目标都是 [2, 14]。两行有效对数为 6、14。三词例子只留下 4 → 2 与 2 → 8。

独立环境从 11 个锁定的 wheel 离线安装，依赖检查通过。本机创建的虚拟环境内各文件长度合计约 575 MB，实际占用会随安装位置和缓存变化。本次用 CPython 3.11.9、PyTorch 2.14.1+cpu，在本机 CPU 上运行。记录的脚本时间不含解释器启动与导入，峰值工作集只计当前 Python 进程。组批和打印用时 2.053 ms，峰值 209,711,104 字节。四项 Python 测试通过。错误掩码在子进程中触发预期的 ValueError，进程非零退出。这里没有开始训练，也没有计算损失值。

Windows x64、i5-10400、32 GB、Node 24.21.0。使用 llama.cpp b13569 和 Qwen2.5-1.5B-Instruct Q4_K_M，权重 1,117,320,736 字节，SHA-256 前缀 `6a1a2eb6d156`，模板前缀 `4e9918361c28`。CPU 四线程，单槽，窗口 2048，批量 128，GPU 卸载 0，温度 0。选材使用本机 BGE 中文小模型与 sqlite-vec。

| 实验 | 就绪 ms | 请求数 | 输入 token | 输出 token | 请求累计 ms | 服务峰值工作集（字节） |
|---|---:|---:|---:|---:|---:|---:|
| 权限矩阵 | 2,198 | 2 | 588 | 33 | 6,207 | 1,789,714,432 |
| 原工作台回归 | 1,925 | 4 | 1,195 | 66 | 7,989 | 1,815,371,776 |

训练实验结束后，另做工作台的六次本机请求。三单核对的原答为完成 2、阻塞 PAY-103，周报原答为本周首次完成 12。工作台保留原有核数、审批和交付流程。

根测试 275 项、分块测试两项、本地身份测试两项、接收端测试两项、发布资源测试两项、追踪测试两项通过。Edge 145.0.3800.82 在隔离教学库的工作台回归完成两份文档的权限隔离、偏好与遗忘、Word 读回（11,340 字节）。重启后原回执仍只有一张，六位接收人读到同版，访客被拒，恢复未再请求模型。固定响应的报告与任务回归通过，资料处理仍显示 3/5，PAY-103 保持阻塞。本机资源已备，测试进程使用限制外连的代理并保留回环，付费 API 费用 0。未验证整机断网、8 GB 设备、桌面 Word、真人协作或生产环境。

**排错**　找不到 torch 先检查 `$py` 是否指向本课的独立环境。若得到 15 行 2 列，先核对 batch_first，再检查沿哪一维求和。有效对数算成 21 时，逐位检查短行最后一个真实字符是否被要求预测填充。

## 从自己的错误记录做一批输入

从[同一项目](../../docs/portfolio.md)的 087 基线挑两条长度不同、可以公开的虚构文本。其中一条保留上次误判的关键线索。自己选编号规则并写下最长行、每条有效长度和预计目标数。把两行正整数列表写入 .local/my-ids.json，保留 0 给填充。运行 `& $py -m lessons.088.lists --compare .local/my-ids.json` 后，逐列圈出第一处人数减少的位置。用一处误填的 0 验证程序会拒绝，然后换回原始值。

保存原题号、编号表、列表和张量对照、一次失败记录。若你缩短批次长度，哪条决定分类的线索会丢失？在进入下一课更新参数前先回答。产品即使不打算训练，也可以用这组输入检查截断风险。[独立短例](answer.md)

下一课用有效的编号做一次真实更新，打印梯度，与学习率为零的结果对照。
