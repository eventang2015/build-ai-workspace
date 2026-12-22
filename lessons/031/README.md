# 031　用 BGE 与 sqlite-vec 找回不同措辞的资料

有人把“测试组须在12月22日前提供脱敏回调样本”改问成“联调用的示例数据该找哪个小组要？”[030 的词典](../030/README.md)能识别几个共同词？再看两份材料，猜猜只差一个数字会不会改变搜索结果。

- [纪要第 2 页](../028/samples/minutes.pdf)写的是 PAY-103、测试组、22 日前。
- [相邻工单](nearby.md)写的是 PAY-104、联调组、23 日前。

本课只交付可回查的候选列表。相似程度无法决定某人是否有权限、某句话是否承诺了交付。先检查来源，再讨论哪条可以交给生成模型。

## 从两支箭头走到一句话

[008](../008/README.md) 把编号查表变成了人造二维向量。真实句子有很多词。我们用 BGE 中文编码器，把整段输入变成一个可以比较的点。

1. **分词。** 使用 BGE 自带的 tokenizer，将一条文本切开并映射成编号，开头有一个特殊位置 [CLS]。它与 Qwen 的词表不同。输入连特殊位置合计最多 512，这里超限直接报错。
2. **上下文。** 每个位置经过多层计算后都带有其他位置的信息。取最后一层的第一个位置代表整句，这种从一组位置选出句向量的方式叫 CLS 池化。输入位置上限和输出向量维度恰好都是 512，两者各有用途。
3. **归一化。** 各分量除以向量长度，把向量变成单位长度。文档和问题必须使用同一套编码规则。本实验两边均不加前缀，一次编码一条。
4. **找邻居。** 对查询向量 q 和候选 d，余弦距离是 `1 − (q·d) / (‖q‖ × ‖d‖)`。距离越小方向越接近。取距离最小的 k 项，就是这里的近邻查询。

先把 q 写成 [1,0]，把 d 写成 [0.6,0.8]。两者长度都为 1，所以距离为 0.4。末尾各补 510 个零，答案不变。[单元测试](../../test/vector.test.ts)把这对数写入或传给真实 SQLite 扩展，关库后重开复算。这一步单独核对算术和存储，真实中文结果见后面的实验。

## 准备本机资源

在本课完整 ZIP 根目录使用 Node.js 24，实测 24.21.0。npm 安装保留可选依赖，按平台获取本地扩展。编码器依赖单独放在 encoder，避免只练之前课程的读者也下载整个推理运行库。

```sh
npm ci
npm ci --prefix encoder --ignore-scripts
npm run encoder:prepare
npm run vector -- doctor
```

- [根锁文件](../../package-lock.json)固定 [sqlite-vec](https://alexgarcia.xyz/sqlite-vec/js.html) 0.1.9，npm 标注 MIT OR Apache。[向量库入口](../../src/vector.ts)通过包内 getLoadablePath 获取扩展路径，检查与锁定版本对应的二进制 SHA-256，再加载并在 finally 里关闭加载入口。预检查询 vec_version()。不要从表单接收扩展路径。
- [编码器锁文件](../../encoder/package-lock.json)固定 [Transformers.js](https://huggingface.co/docs/transformers.js/en/custom_usage) 4.3.2（Apache-2.0）和 ONNX Runtime Node 1.30.0。ONNX 是这个模型的计算图文件格式，运行库负责在 CPU 上执行。锁文件包含其他平台和 Web 依赖，下载量明显大于模型文件。若慢速网络下 npm 超时，可给上述安装命令增加 `--fetch-timeout=1800000`。
- [Xenova 转换版](https://huggingface.co/Xenova/bge-small-zh-v1.5/tree/75c43b069aac4d136ba6bc1122f995fedcfd2781)对应 [BAAI 原始模型](https://huggingface.co/BAAI/bge-small-zh-v1.5)（原卡标 MIT，转换仓的许可字段未单列）。[清单](../../encoder/model.json)锁定提交和四个文件的 SHA-256。q8 使用 model_quantized.onnx，24,010,842 字节，加配置和分词器共 24,451,050 字节。仓库不分发权重。

[准备脚本](../../encoder/resources.mjs)只在显式 prepare 时联网下载缺失文件，校验后存入 .local/resources/Xenova/bge-small-zh-v1.5，模型在其中的 onnx 子目录。若下载失败，可从上面的固定提交按清单逐个下载，保留目录层级，再执行 prepare。摘要不符会停止，请把损坏的那一份单独移开后重新核对。

**离线导入**　联网机器和目标机器保持相同系统、架构、Node 与 npm 版本。在两条安装命令后都加 `--cache .local/npm-cache --no-audit`。准备成功后复制 .local/npm-cache 和 .local/resources 到目标机解压目录的相同位置。安装时再加 `--offline`。运行 prepare 复核已有文件，随后保持外网断开，保留回环。已有模型目录也可以设置 PAY_RESOURCES 指向含 Xenova 的资源根目录。

doctor 需要同时看到扩展版本 v0.1.9、长度 512 和接近 1 的范数。若提示找不到 vec0 或 sharp，先检查平台和 npm 的 omit 配置。若模型文件缺失，默认运行入口会失败，不会自动联网、改用预存向量或切换到云服务。

## 建库后另开进程提问

```sh
npm run vector -- build
npm run vector -- search
npm run vector -- search "PAY-103"
npm run vector -- check "联调用的示例数据该找哪个小组要？"
node --test test/vector.test.ts test/encoder.test.ts
npm test
npm run demo -- --model mock
```

[语料入口](corpus.ts)复用 028 的来源和 030 的按行切分，另加两条相邻编号和一条[其他项目的干扰](other.md)。build 在 .local/semantic.sqlite 建库，分别按 PAY 团队和 OPS 审核组分批编码。后续 search 重新打开库，只编码命令中输入的新问题。你可以再换成自己的问题。check 会在数据库保存点内临时修改版本标记并撤回纪要，验证后回滚。

打开[推理入口](../../encoder/runtime.mjs)。禁止远程模型，明确选择 CPU、q8、4 个算子内线程、1 个算子间线程和顺序执行。先用分词器检查长度，避免默认截断。注意 q8 描述的是模型权重量化，输出仍用 Float32Array。每个片段单是向量就占 `512 × 4 = 2048` 字节，另有原文、编号和数据库开销。

```ts
const output = await extractor(text,{pooling:settings.pooling,normalize:settings.normalize})
```

[配置指纹](../../encoder/profile.ts)把模型版本、文件摘要、库版本、池化、维度等一起编码后计算摘要。不同模型即使输出都是 512 维，坐标含义也可能不同。embedScope 先编码，在短写事务中复查片段身份和正文，再写入二进制列。nearest 先核对问题指纹、长度和范数，再核对所有当前获准行的版本、正文摘要与维度。

```sql
SELECT key,vec_distance_cosine(value,?) AS distance
FROM embeddings WHERE key IN (SELECT value FROM json_each(?))
ORDER BY distance,key LIMIT ?
```

第二个参数是读取权限筛选后的片段编号列表。看不到的文件不能挤占前五。采用 [sqlite-vec 的逐行距离查询](https://alexgarcia.xyz/sqlite-vec/features/knn.html)，在 n 条获准片段上计算距离约需 O(n × 512)，再选最小的几项。适合课堂小库，无大规模性能承诺。这里还有逐页取原文和复核摘要的开销。

## 把成功和失败放在一起

再试一个不含“退款”的问题，核对两种办法给目标段落排的名次。先在纸上选出支持文字，再展开[对照入口](probe.ts)里的目标编号。两路都用同一批 32 条可见材料。

```sh
npm run vector -- search "办理退钱时得记下哪些信息？"
node lessons/031/probe.ts
```

下表摘自[本次实测](observed.json)。数字是指定片段在完整列表里的名次，从 1 起算。前五名以外视为本次页面大小下没有找回。前四行指定 PAY-103 交样约定为要找的目标，缺少编号的问法有歧义，可能还需向用户确认工单。

| 输入 | 目标 | BGE 名次 | BM25 名次 |
|---|---|---:|---:|
| 回调样本由谁负责，什么时候交？ | MIN 第 2 页 [61,90) | 13 | 6 |
| PAY-103 | 同上 | 3 | 2 |
| 联调用的示例数据该找哪个小组要？ | 同上 | 8 | 未命中 |
| PAY-103 的脱敏回调样本最迟哪天由哪个部门提交？ | 同上 | 2 | 1 |
| 办理退钱时得记下哪些信息？ | REQ [59,91) | 1 | 10 |
| 怎样去掉个人信息再交测试数据？ | REQ [17,50) | 1 | 2 |

“退钱”找到了要求附原始订单号和退款状态的规定，距离 0.31344。反过来，输入 PAY-103 时第一名是 PAY-102。即使把编号和任务一起写清，排第一的仍是相邻的 PAY-104。只凭向量第一名就声称是联调组负责，会把责任和日期都写错。这组问题用于解释现象，包含观察失败后的补充题，不能当独立盲测。

**怎样排查异常。** 搜索打印第一名距离和手算复核值。默认问题第一名 0.32762477，取回二进制向量按点积复算 0.32762510，差值小于 0.00001。算术吻合后，仍要查看表里的语义名次。遇到“请重建索引”，先核对模型指纹、文件和版本，再重新 build。不能只改库中记录的维度。若看见 OTHER，先检查传入查询的项目与受众、SQL 过滤条件以及是否误用了另一组的候选表。

**复现实测条件。** Windows x64、i5-10400、32 GB，SQLite 3.53.4。预置后 npm 使用离线缓存，运行进程的外部 HTTP(S) 代理指向不可用回环端口，编码器关闭远程加载。未断开整机网络。建库进程加载含校验 331.1 ms，38 条编码与写入 141.1 ms，进程峰值 184272 KiB。默认搜索进程另起，加载 331 ms，编码 10 ms，筛选与查距 1.8 ms。时间不含 npm 启动，未清空系统文件缓存，峰值只统计该 Node 进程。未使用付费 API，8 GB 机器和并发负载待验。

本次 check 先验证 OPS 独立可查 OTHER，再把问题向量缩短一维、临时替换库内模型标识，均被拒绝。撤回纪要后，PAY 的 32 条降至 7 条，重新搜索看不到 MIN。保存点回滚后再搜可见原始样本。每次的 .local/vector-search.json 会覆盖上次搜索记录，完整对照写到 .local/probe.json。旧命令 `npm run bm25` 按 030 继续生成周报，模型资源按 [006](../006/README.md) 另备。本课保留向量为独立候选来源，下一课把两种次序合并。

**个人项目**　准备一对容易混的客服编号和一句不含原词的问法，写下预期依据。记录真实排名，另用异组副本、换版本和失权分别验证。[迁移自查](answer.md)
