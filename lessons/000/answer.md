# 维修点交接

输入只有工单，能列两件待取件，无法推断有两位顾客。联系谁还需核对工单关联人和允许的联系方式。下面可粘贴到 Node 交互终端。

```js
const rows = [{id:'R1',status:'待取件'},{id:'R2',status:'已取件'},{id:'R3',status:'待取件'}]
const ids = rows.filter(t => t.status === '待取件').map(t => t.id)
require('node:assert/strict').deepEqual(ids, ['R1','R3'])
```

把 R2 也放入期望列表就会失败。即使数量正确，把 R3 换成 R2 也应失败。

## 起点自测记录

本课独立修订包根 README 写有 000 和 lesson-000-fix1。后续快照也保留 000 自测，认版本要看根目录说明。进入 lessons/000 后再写 lessons/000/check.mjs，会重复两层目录。可以在这一层直接运行 `node check.mjs`，课件其余命令统一约定从根目录运行。

| 只改反例输入 | 程序退出码 | 必须核对的现象 |
|---|---:|---|
| 原值 3 | 0 | 同时看到完成 2 与拦截 3 |
| 改为 2 | 1 | 正例仍通过，随后出现 Missing expected exception |
| 还原 3 | 0 | 两行再次通过 |

日志开头不能证明程序最后顺利结束。直接在命令后取退出码，中途执行别的命令可能把它换掉。
