import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { tickets } from '../../workbench/ticket-receiver.mjs'

function progress(proposal, readKnown) {
  if (proposal?.action !== '查看' || Object.keys(proposal).length !== 1) {
    throw new Error('只允许查看已授权的原单')
  }
  return readKnown()
}

mkdirSync('.local',{recursive:true})
const path = '.local/read-only-'+randomUUID()+'.sqlite'
const api = await tickets(path)
try {
  // 准备阶段。直接写入同一张教学表，业务实验从只读连接看到旧单时开始。
  const operation = randomUUID()
  const setup = new DatabaseSync(path)
  try {
    setup.prepare('INSERT INTO followups(operation,target,title,ticket,receipt) VALUES(?,?,?,?,?)')
      .run(operation,'PAY','跟进 PAY-103 脱敏回调样本','PAY-F1',randomUUID())
  } finally { setup.close() }

  const db = new DatabaseSync(path,{readOnly:true})
  try {
    const rows = () => db.prepare('SELECT * FROM followups ORDER BY operation').all().map(r=>({...r}))
    const before = rows()
    let calls = 0
    const readKnown = () => {
      calls++
      return api.request(operation)
    }
    assert.deepEqual(await progress({action:'查看'}, readKnown),before[0])
    for (const proposal of [
      {action:'创建'}, {action:'查看',operation:randomUUID()}, {action:'查看',target:'PAY-QA'}
    ]) assert.throws(()=>progress(proposal,readKnown),/只允许查看/)
    assert.equal(calls,1)
    assert.deepEqual(rows(),before)
    assert.deepEqual(api.calls,[{operation,method:'GET',status:200}], '核对接收端方法')
    console.log('READ ONLY PASS', 'GET 1 POST 0 拒绝 3 原单未改',path)
  } finally { db.close() }
} finally { await api.close() }
