# 028　让需求文档与会议纪要带着出处入库

[027](../027/README.md) 里你能直接指出 M1。主管今天问“能给我看原件第几页吗？”明天另一位同事拿来完全一样的文件，要求只给 OPS 审核组看。先预测两件事：文件指纹能否直接当档案编号？扫描件用鼠标能看见文字，程序也一定能读到吗？

## 从空目录做一次交接

解压本课，使用 Node.js 24。版本实测 24.21.0，内置 [SQLite](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) 3.53.4。SQLite 把关系表保存在一个本地文件里，无需启动数据库服务。PDF 解析采用 [unpdf](https://github.com/unjs/unpdf) 3.1.0（MIT）提供的 PDF.js。npm 从公开源按[锁文件](../../package-lock.json)的 integrity 校验包。首次联网执行 npm ci，离线机按[001 的缓存方法](../001/README.md#install)准备包含本次新增包的缓存，再执行 `npm ci --offline`。

```sh
npm ci
npm run library
npm run library -- read
npm run library
```

第一条应用命令从[清单](sources.json)读四笔档案，在 .local/library.sqlite 建表。对照下表，先看状态，再数页。characters 来自 SQLite 的 length，包含换行。

| 档案 | 项目与受众 | 页号 | 状态 | 字符数 |
|---|---|---|---|---:|
| REQ，需求 | PAY team | 1 | ready | 92 |
| COPY，同份需求 | OPS audit | 1 | ready | 92 |
| MIN，纪要 | PAY team | 1、2 | ready | 243、235 |
| IMG，扫描件 | PAY team | 1 | pending | 0 |

第二条命令在新进程里打开库，PAY 团队看见 `MIN@1/1、MIN@1/2、REQ@1/1`，OPS 审核组只看见 COPY。打开[两页纪要](samples/minutes.pdf)，在第 2 页找到“测试组须在12月22日前提供脱敏回调样本”。第 1 页只是参会名单和状态。读出的长行可能在一个词中间换行，核对时以 PDF 为准。第三条命令再导入一次，仍应是五行。

## 先分清哪一列能回答什么

假设把文件 SHA-256 直接设为主键。对[同一份需求](samples/requirements.md)的第二次登记会碰到已有记录。忽略它，审核组拿不到自己的档案。把两个团队的授权合并，一方撤回资料时就难以解释另一方为何仍有权读取。我们的设计分三层。

- sources 用 id 识别独立档案，保存项目、受众和启用标记。REQ 和 COPY 可以分别停用。
- versions 用 (id, version) 指定一次提交。文件名便于追溯，hash 是原始字节的 SHA-256 指纹，可发现同一个版本被换了内容。仅改变 PDF 元数据也可能改变指纹。
- pages 用 (id, version, page) 定位文本。PDF 从 1 编页，Markdown 全文算一个逻辑页。外键让每页都有对应版本。MIN@1/2 表示 MIN 第一版第二页。

打开[导入实现](../../src/library.ts)，沿 importSamples → parseSource → saveSources 追一遍。先把文件读成字节，限定为随课目录下的简单文件名。Markdown 严格解 UTF-8。PDF 按页取文字项，遇到 hasEOL 保留换行，最后释放解析任务。空白页保留页号，标记 pending（待识别）。ready 仅表示提取到非空文本。多栏、乱码和只有页眉有文字的文件还需另外检查。

解析在写事务之前完成，避免一边持锁一边等 PDF。事务把这批写入作为一次变更。看这段简化的流程，再去找实际的参数绑定和冲突分支。

```ts
db.exec('BEGIN IMMEDIATE')
try {
  // 逐条检查归属、旧版本和指纹，插入新版本及其各页
  db.exec('COMMIT')
} catch (error) {
  db.exec('ROLLBACK')
  throw error
}
```

把已有版本再导入一次，文件名和摘要一致就跳过，不能顺手恢复已停用的档案。若同版本内容冲突，哪怕前面刚登记过一份新材料，也要撤销整批写入。小样本可以把解析结果都放进内存，内存消耗随本批总文本量增长，大批量导入要另定批次与失败恢复单位。

## 最新版为空时会发生什么

在 readablePages 找到这两项条件。

```sql
AND p.status='ready'
AND v.version=(SELECT max(version) FROM versions WHERE id=s.id)
```

子查询从该档案的**全部版本**找最大版本号。假定第一版承诺周五交付，第二版是一张尚未识别的扫描件。先剔除空页再取可读的最大版本，会把旧承诺带回来。这里第二版没有可用页，结果应为空。同时检查项目、受众和 active。当前身份由[实验入口](load.ts)指定，导入管理员能看清单。真实登录、上传隔离和数据库文件保护仍待后续实现。

## 手写四行数据来检验这条 SQL

拿一份档案 X，各写两页。第一版第 1 页“交样会”，第 2 页“周五交”。第二版两页都是还没识别的扫描页。在纸上写出四个主键，再分别给请求方返回“这一版有几页”和“现在有几页可以作为证据”。先不看答案。

从根目录运行 `node lessons/028/order.mjs`。这个[最小实验](order.mjs)把手写的页文本直接交给保存函数，使用独立内存库，不做 PDF 解析。先只存第一版，再存第二版。每一步都看两种查法。故意写错的那条 SQL 先在可读页里选最大版本，正常查法先在所有版本里选最新。哪一条会让已经更正的旧承诺重新出现？

把第二版改成只有第一页能读，“交样会已改期”，第二页仍为空。再画一次表。若新页没给日期，是否允许从旧页补一个周五？用[个人项目](../../docs/portfolio.md)的 027 证据做同样的实验，保留档案编号和两版实际可见页。

## 给扫描件一次机会

打开[扫描件](samples/scan.pdf)，这张图来自纪要第 1 页。它的文字层为空。有现成简体中文识别组件的 Windows 机器可以用 Windows PowerShell 5.1 跑本地光学字符识别（OCR），其他机器可直接检查[实测记录](ocr-observed.json)。

```powershell
powershell.exe -NoProfile -NonInteractive -File lessons/028/ocr.ps1
Get-Content .local/ocr.json -Encoding UTF8
npm run library -- read
```

[脚本](ocr.ps1)按 PDF 页号渲染，给每页记录语言、宽高和文字。本机 zh-Hans-CN 从第 1 页 794 × 1123 像素里读出了“PAY 一 101”。对照原图应为 PAY-101。保留原答供复核，查询结果中依然没有 IMG。缺语言包或策略限制就跳过扩展，不更改系统设置。

## 复验和排错

```sh
node --test test/library.test.ts
npm test
npm run pay -- --ticket PAY-103
npm run demo -- --model mock
```

[测试](../../test/library.test.ts)会关闭再打开库，核对两条原文，撤掉 REQ 后重导，确认 COPY 还在。另用“合同 A / 合同 B”触发同版冲突，检查先写的 NEW 一并回滚，再给合同加一版空白正文。真实只读工具仍返回来源 D 和阻塞，显式模拟周报完成 2 项。027 的手选入口保留，自动选段要等到检索课。

若提示“未找到已授权的纪要第 2 页”，先核对当前目录、导入状态和档案是否停用。出现“同版本内容冲突”时查清文件差异，真实修订应升版本。切勿删除旧库掩盖冲突。

**个人项目**　给上一课的证据增加一份同文异组副本，再模拟撤回和一版空白更正。画出两组读者各能看到哪些页，用测试验证。[对照答案](answer.md) 下一课试试把一页切成小段后，责任和日期还能否同时找回。
