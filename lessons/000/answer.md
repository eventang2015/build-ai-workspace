# 维修点交接

输入只有工单，能列两件待取件，无法推断有两位顾客。联系谁还需核对工单关联人和允许的联系方式。下面可粘贴到 Node 交互终端。

```js
const rows = [{id:'R1',status:'待取件'},{id:'R2',status:'已取件'},{id:'R3',status:'待取件'}]
const ids = rows.filter(t => t.status === '待取件').map(t => t.id)
require('node:assert/strict').deepEqual(ids, ['R1','R3'])
```

把 R2 也放入期望列表就会失败。即使数量正确，把 R3 换成 R2 也应失败。
