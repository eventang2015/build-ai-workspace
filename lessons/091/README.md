# 091　监督微调的输入与训练目标

同事给出一个建议。把两句工单和“高风险”三个字拼在一起，模型每个位置都预测下一个字，损失降下来就可以用于交接判断。先算一算，若一段工单有 40 个字，目标只有一个标签，预测工单正文和预测答案各占多少次计分？

按下文的模板，用户标记后是 40 个正文位置，再有一个助手标记和一个标签。如果所有下一项都计分，正文占 40 次，助手标记占 1 次，答案只占 1 次。即使模型能背下正文，也可能没学会回答。今天只要求模型在读完交接材料时选一个风险标签。我们会用一段独立的玩具语料在 CPU 上从头训练一个很小的模型，把它保存为基座。再从基座开始做监督微调，检查每一次应当计分的位置。工作台的 Qwen 文件保持原样。

## 先把输入、答案和损失拆开

**监督微调**（Supervised Fine-Tuning，SFT）用已有模型作起点，给它成对的输入和期望输出，让参数朝提高正确答案概率的方向更新。先在 [090](../090/README.md) 的 R-001 工单核对今日未交的事实，答案是高风险。本课用单个专用编号表示一类。角色标记由程序添加，教材中的尖括号方便人读。

```text
完整序列    <user>  字一  字二  …  句号  <assistant>  <high>
模型输入    <user>  字一  字二  …  句号  <assistant>
下一项        字一  字二   …   句号  <assistant>  <high>
损失目标      忽略  忽略   …   忽略     忽略       6
```

回到 [088](../088/README.md)，把后一项配给当前项。现在还要筛一次。正确预测正文中的“截”“止”得不到标签分。目标数组只有最后一项是 6，其余位置填 −100。普通标签用 5。当前协议读一个词就结束，不另外训练结束符。若标签也放进输入让模型原样抄回，会导致训练时看见答案、预测时却看不见。

```python
context = prefix(row["text"], vocab)
answer = HIGH if label(row) else NORMAL
tokens = (context + [answer])[:limit]
if len(tokens) <= len(context):
    raise ValueError("截断后没有答案")
return tokens[:-1], [IGNORE] * (len(context) - 1) + [answer]
```

[example 与 objective](../../training/tiny.py) 要求每行至少一项可计分。`IGNORE` 只出现在目标数组里。右侧填充在输入用 0，在目标用 −100。交叉熵把有效答案在**整个词表**中的概率纳入计算。把正确标签从两类中挑出来与让模型自行从全词表生成正确编号是两种不同的验收条件。

## 从 010 的一层计算搭出基座

看 Tiny 的 `forward`，沿 [010](../010/README.md) 的查询、键和值读。输入是批次乘长度的编号。每个编号和位置各查出 32 个数，逐项相加。一个注意力头算出每对位置的分数，上三角被屏蔽，让当前词看不到后文。经过加权、残差、层归一化和逐位置的前馈层，最后投影成每个位置的 198 个候选分数。

层归一化在同一位置内部按特征调整中心与尺度，再应用可学的缩放和平移。这里有两次。前馈层先将 32 维映射到 64 维，逐个应用 GELU 非线性函数，再回到 32 维，与原输入相加。注意力负责在位置间传递信息。**因果掩码限制能读到的前文，损失掩码决定对哪些答案计分。** 虽然正文位置不单独计分，它们参与了最后一项的注意力运算，梯度仍能回到输入嵌入和注意力参数。

[玩具语料](toy.txt) 是另外写的十二行短句，没有风险标签。每行以用户标记开头，最后跟结束标记。预训练时用 [089](../089/README.md) 的移位分类目标，每个非填充的下一项都参与损失。全批训练 32 步，学习率 0.005。保存的 `base.pt` 只有模型参数。本课以此检查点作为微调起点。预训练和微调共用训练集词表，玩具语料里的表外字也会变成未知编号。这个规模只能验证能否学、能否复建，不能由此推断大模型在企业中的效果。

## 在独立环境完成一次更新

按[安装与离线导入](../../training/README.md)准备 CPython 3.11 与 CPU PyTorch。关掉本次练习的推理服务。在完整快照根目录用 PowerShell 运行。下面的训练会重建 `.local/full` 下的同名练习文件，需要比较历史运行时先另存它们。

```powershell
$env:PYTHONUTF8 = '1'
$env:PYTHONDONTWRITEBYTECODE = '1'
$py = (Resolve-Path .local/learn/Scripts/python.exe).Path
& $py -m training.corpus
& $py -m training.sft
& $py -m unittest discover -s lessons/091 -v
```

预期 `mask` 只有一个 1，`firstGrad` 给出首步各参数张量的梯度范数，也就是把梯度元素平方求和再开方。`SFT PASS` 后面是选中步数、重载后的验证损失和可训练标量数。依次查看 `.local/sft.json` 的 base、fit.start、fit.firstGrad、fit.checkpoints 和 fit.restoredLoss。

打开[训练循环](../../training/sft.py)。只取训练和验证材料，随机种子 91 重建模型，单独用 910 生成每轮的样本顺序。一次 8 行，48 行训练材料每 6 步过一遍，共 48 步。优化器换成 AdamW，它会根据过去的梯度及梯度平方的移动平均调整各参数的步幅。本例关闭权重衰减，学习率 0.004。不能直接用上一课普通 SGD 的算式复算这个优化器。

每 6 步用验证组 8 个事件重新计算损失，不据此反向传播。挑最小值，并列时选较早者。不要把训练时一批 8 行的损失当成固定验证集的分数。保存的是[模型状态字典](https://docs.pytorch.org/tutorials/beginner/saving_loading_models.html)，核对时按参数名排序，对数据类型、形状和原始数值一起求摘要。脚本重新载入选中的文件，要求摘要与验证损失对应。这里没有保存优化器进度，因此只能从头复现训练或载入阶段参数做推理。

## 主动制造失败

```powershell
& $py -c "from training.corpus import load; from training.tiny import example; d,v=load(); example(d['train'][0],v,limit=5)"
```

预期非零退出并报告“截断后没有答案”。[测试](test_sft.py)还检查因果性、首行全部屏蔽时的拒绝、两次独立预训练的参数摘要和验证选点。[不同平台的复现边界](https://docs.pytorch.org/docs/stable/notes/randomness.html)仍需留意。即使固定种子也要记录软件、硬件和运行配置。请只载入自己构建的练习文件。

## 回到 PAY

先结束训练实验，再按 [052](../052/README.md) 准备工作台的 CPU 资源与 Edge。两套环境各自测试。训练没有改写 Qwen。工作台不把微型模型的结果写进周报。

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

看[本机记录](observed.json)。第一条训练样本输入长 20，最后一个输入为助手标记 3，对应目标 6。前面 19 个目标都是 −100。全部 48 行训练输入里都没有答案编号，每行只有一个计分位置。首步 token.weight、query.weight 和 head.weight 的梯度范数分别约为 0.5442、1.1122 和 5.0577。

预训练第 1 和第 32 步更新前的损失分别是 5.443415 和 0.818277。玩具语料没有未知字。初始化参数摘要从 `719b303e003f` 变成基座的 `dcf07835972d`，基座文件 94,693 字节。微调前验证损失 8.316607，按下面八次验证选择版本。

| 步数 | 6 | 12 | 18 | 24 | 30 | 36 | 42 | 48 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 验证损失 | 4.210342 | 2.571828 | 1.419326 | 0.904394 | 0.750219 | 0.705756 | **0.704195** | 0.706911 |

第 48 步最后一批训练损失约 0.598074，但最后一次验证比第 42 步差。按约定选择 42，重载损失 0.704195499420166，参数摘要前缀 `4c3608ba5cf3`。加载两个文件逐元素比较，本轮可训练的 22,406 个标量中有 21,094 个值与基座不同。未出现的位置向量等参数可能没有更新。你可以在自己的运行目录按实际选中的文件名复算。

```powershell
@"
import json
from pathlib import Path
import torch

report = json.loads(Path(".local/sft.json").read_text(encoding="utf-8"))
chosen = report["results"]["fit"]["best"]["file"]
folder = Path(".local/full")
a, b = [torch.load(folder / name, map_location="cpu", weights_only=True)
        for name in ["base.pt", chosen]]
changed = sum((a[k] != v).sum().item() for k, v in b.items())
print(changed, sum(v.numel() for v in b.values()))
"@ | & $py -
```

本次用 CPython 3.11.9、PyTorch 2.14.1+cpu，在本机 CPU 上运行。记录的脚本时间不含解释器启动与导入，峰值工作集只计当前 Python 进程。含预训练、首次创建优化器与读写在内的脚本计时 23,107.930 ms，其中 fit 计时 221.073 ms，峰值 301,191,168 字节。三项 Python 测试通过，短窗口命令也实际报出 `ValueError: 截断后没有答案`。这里只选了验证损失最低的版本，没有评分最终组，也没有微调 Qwen。

Windows x64、i5-10400、32 GB、Node 24.21.0。使用 llama.cpp b13569 和 Qwen2.5-1.5B-Instruct Q4_K_M，权重 1,117,320,736 字节，SHA-256 前缀 `6a1a2eb6d156`，模板前缀 `4e9918361c28`。CPU 四线程，单槽，窗口 2048，批量 128，GPU 卸载 0，温度 0。选材使用本机 BGE 中文小模型与 sqlite-vec。

| 实验 | 就绪 ms | 请求数 | 输入 token | 输出 token | 请求累计 ms | 服务峰值工作集（字节） |
|---|---:|---:|---:|---:|---:|---:|
| 权限矩阵 | 2,320 | 2 | 588 | 33 | 6,608 | 1,789,628,416 |
| 原工作台回归 | 1,931 | 4 | 1,195 | 66 | 8,097 | 1,814,601,728 |

训练实验结束后，另做工作台的六次本机请求。三单核对的原答为完成 2、阻塞 PAY-103，周报原答为本周首次完成 12。工作台保留原有核数、审批和交付流程。

根测试 275 项、分块测试两项、本地身份测试两项、接收端测试两项、发布资源测试两项、追踪测试两项通过。Edge 145.0.3800.82 在隔离教学库的工作台回归完成两份文档的权限隔离、偏好与遗忘、Word 读回（11,341 字节）。重启后原回执仍只有一张，六位接收人读到同版，访客被拒，恢复未再请求模型。固定响应的报告与任务回归通过，资料处理仍显示 3/5，PAY-103 保持阻塞。本机资源已备，测试进程使用限制外连的代理并保留回环，付费 API 费用 0。未验证整机断网、8 GB 设备、桌面 Word、真人协作或生产环境。

**排错**　训练损失很低时把输入和标签并排打印，检查是否把答案放进输入。若验证损失先降后升，按预定规则选检查点。重载结果不同，先核对数据、模板、词表与模型的数值摘要，再查推理时是否使用 eval。

**个人项目**　把一个方案审批事件写成输入与期望回答。标出证据、模板、答案、填充各自在哪些位置起作用。试一次过短窗口，再定义验证时的选点规则。[参考答案](answer.md)

下一课保留同一监督任务与批次顺序，冻结基座，只训练低秩适配器。
