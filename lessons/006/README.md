# 006　让同一份脚本连接本地推理服务

[001](../001/README.md) 留了个悬念。当时我们写好一条正确答案，又故意写错两条，证明宿主能核对事实。现在请把“模型会不会写对”和“程序会不会放错”分开预测。看过 [005](../005/README.md) 的选型卡，再做这一课。

[两种模型的实测、原答和边界](results.md)

## 一次请求要经过什么

```text
模型文件 GGUF → llama.cpp 加载权重、模板和分词器
                        ↓
工单文件 → npm start → 回环 HTTP → llama-server 生成文本
    └→ 本地复算 ────────────────→ 审查原答 → 事实句或拒绝
```

**权重**是训练后保留下来的数字。**推理引擎**按模型的结构执行计算。**服务**提供一个长时间运行的进程，权重可以留在内存里，多次 HTTP 请求不用每次重载。把 GGUF 放进文件夹，只完成了第一步。`127.0.0.1` 是本机回环，服务只监听这个地址，局域网的同事无法用你的地址直接访问。应用仍按 001 的契约请求 `/v1/chat/completions`。

## 先把依赖备齐

用 [Node.js 24.21.0 和 npm](../001/README.md#install)。准备脚本调用系统已有的 curl 和 tar。提供 Windows x64 CPU 包和 Ubuntu x64 包的校验值，实测范围见本课记录。首次运行从课程根目录执行。

```sh
npm ci
npm run doctor
```

[检查脚本](../../scripts/local.ts) 打印系统、CPU、逻辑处理器数、可用内存、磁盘、端口及文件摘要。没有资源时会报“缺失”，退出 1。先查空间，除了模型还要留安装包、解压目录和应用空间。不要为腾资源关闭别人的服务。预检不保证推理必然成功。

```sh
npm run models:prepare
npm run doctor
```

默认只准备 [Qwen 1.5B 的固定修订](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/tree/91cad51170dc346986eccefdc2dd33a9da36ead9) 和 [llama.cpp b13569](https://github.com/ggml-org/llama.cpp/releases/tag/b13569)。若从 Hugging Face 下载很慢，可主动选 `npm run models:prepare -- default modelscope` 使用 [Qwen 的 ModelScope 文件](https://modelscope.cn/models/Qwen/Qwen2.5-1.5B-Instruct-GGUF/files)。两条路径都必须和同一份 [模型清单](../005/models.json) 完全匹配。不同源之间切换前先移走未完成的 .part 文件。

| 资源 | 字节数 | SHA-256 |
|---|---:|---|
| qwen2.5-1.5b-instruct-q4_k_m.gguf | 1117320736 | `6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e` |
| llama-b13569-bin-win-cpu-x64.zip | 27740731 | `778bfaefae5324ce9f5d1e188a5ed58890de06c9bc136510b7829e8318aceccc` |
| llama-b13569-bin-ubuntu-x64.tar.gz | 24812678 | `0cd4c60cfb28431e971131d3521c37031da56eb31afad4df4576e9fe4537f263` |

发布方标识为 Qwen Apache-2.0、[llama.cpp MIT](https://github.com/ggml-org/llama.cpp/blob/b13569/LICENSE)。保留原包与随附许可。本仓不分发这些文件。离线导入时把 GGUF 和本平台原压缩包按表中名字放进 `.local/resources`。也可把环境变量 `PAY_RESOURCES` 指向自己的资源目录。`doctor` 只读文件内容，大小不对就停止，大小相同还会流式计算 SHA-256。校验失败时隔离错误文件，重新获取，保留清单。启动会在 `.local` 生成新的 runner 子目录，停机后可清理本次解压副本并保留原包。

## 两个终端，先观察真实响应

备好文件后断开外网，保持本机回环可用。终端 A 执行 `npm run model:start`。等到服务就绪。打开 [启动代码](../../scripts/local.ts)，对照日志查配置。

| 参数 | 这次要控制的变量 |
|---|---|
| `--offline`、`--host 127.0.0.1` | 使用本地资源，监听回环 |
| `-ngl 0`、`-t 4` | 禁用 GPU 层卸载，生成用四个 CPU 线程 |
| `-c 2048`、`-np 1` | 给一次生成 2048 个文本单元的位置，先串行做题 |
| `-b 128 -ub 128` | 控制处理输入时的批量，限制临时计算规模 |
| `--alias qwen-local` | 和 [请求中的名字](../../src/model.ts) 对上，实际版本仍查文件指纹 |

终端 B 仍在源码根目录。下面命令逐条运行，先记录再解释。

```sh
npm start
npm start
npm start -- --file lessons/006/switch.json
npm start -- --facts-first
npm start -- --file lessons/006/switch.json --facts-first
npm start -- --timeout-ms 1
```

前两次输入和 001 完全相同，人工答案为 2、PAY-103。第三次[替换全部工单](switch.json)，应核对 1、PAY-201 与 PAY-203。每次先找“原答”，再找复核决定。三行严格匹配时程序用已核字段交付。编号遗漏、数字错误或格式不符应标记失败，保留原答并退出 2。模型写出其他措辞时仍按相同标准打分。

第四、五次显式改用 `--facts-first`。查看 [factsPrompt](../../src/report.ts)，它接收 count 返回的数字和编号，拼成头两行交给模型照录并补写说明。先预测这种做法能否修复错数，再读说明有没有凭空多出承诺。两组都经过同一个 review，程序只交付核实过的两项。

最后一次把等待时间压到 1 毫秒。`AbortSignal.timeout` 给请求关联一个到期信号，到时客户端放弃等待。看到“请求超时 1 ms”和“未交付”才算走到超时路径。客户端退出不能证明引擎已经停止计算。这里不自动重试。

现在只在自己开启的 A 中按 Ctrl+C。B 再执行 `npm start`。端口空闲时应报“本机 Qwen 请求失败”，退出 1，没有原答。如果端口被占用，不要接管未知服务。先确认是否自己上次的实例。若加载很慢，分开看校验时间和服务就绪时间。内存吃紧时先减少自己运行的并发任务，不改业务事实。若提示词加回答超过窗口，应缩小任务。

## 复现实验并读记录

确保自己的服务已经停止，再运行 `npm run model:verify`。[独立验收程序](../../scripts/verify.ts) 会预检，启动本次进程，用真实的命令行入口跑原题两次和换单一次，再单独测一次流式回答、两次先统计的对照和一次超时。关闭自己启动的服务后补停机请求。结果写入 `.local/verify-default.json`，重跑前先复制需要保留的旧记录。

- `readyMs` 从拉起进程计到健康检查通过，不含下载、摘要校验和解包。重复启动可能命中操作系统文件缓存。
- `original`、`repeat`、`changed` 保存退出码、标准输出与错误。计时含读数据、请求和核对。`stream.first` 从另一次请求开始计到首个非空文本片段，可能包含多个 Token。它与引擎内部首 Token 计时有差异。
- `peak` 是推理进程的峰值驻留内存字节数，不包含操作系统和其他进程。`timeout` 和 `stopped` 用来查失败行为。
- 客户端启用仅本次有效的本地拒绝代理，先用保留域名做探针，确认 HTTPS 外连会被拒绝，回环直连。引擎加离线参数。这个应用层检查与操作系统断网分开记录。

`npm test` 还会检验损坏文件、型号拼写和超时分支。`node lessons/000/check.mjs` 与 `npm run demo -- --model mock` 仍可单独运行。真实调用的原答允许失败，拒绝错误输出是程序的职责。验收时要能拿出模型文件摘要、运行器版本、原答、宿主判定和实际交付，分别指出哪一步耗时、哪一步拒绝。

**选做对照。** 显式运行 `npm run models:prepare -- optional`，然后 `npm run model:verify -- optional`。小型号文件清单和许可见 [005](../005/README.md)，结果保存到 `.local/verify-optional.json`。每次只加载一个模型。比较同一输入的事实正确性、格式、时延和内存。默认型号保持不变。

**第 1 篇个人作业。** 为客服回访画一张决策草图。断开模型后还有哪些事实能确认，什么判断必须等明天？先写一个会被拒绝的错误样本，再写可交付的版本。[参考答案](answer.md)

下一课，把同一份提示交给分词器，看看 2048 个位置究竟被谁占用。
