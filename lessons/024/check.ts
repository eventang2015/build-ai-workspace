import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { choose } from '../../src/skills.ts'

export function checkFramework(file:string) {
  const record = JSON.parse(readFileSync(file,'utf8'))
  const {results,names} = record
  const lock = readFileSync(new URL('../../framework/package-lock.json',import.meta.url))
  assert.equal(record.lock,createHash('sha256').update(lock).digest('hex'))
  assert.equal(results.length,2)
  const [a,b] = results
  assert.equal(a.implementation,'manual')
  assert.equal(b.implementation,'framework')
  const skill = choose('周报',names)!
  for (const row of results) {
    assert.equal(row.skill.hash,skill.hash)
    assert.equal(row.stop,'完成')
    assert.deepEqual(row.paths,['/projects/PAY/tickets','/projects/PAY/tickets/PAY-103'])
    assert.equal(row.modelCalls.length,4)
    assert.match(row.markdown,/完成数：2\n阻塞编号：PAY-103\n- PAY-103 · 脱敏回调样本已延期。 \[D v1\]/)
    const [first,second,third,last] = row.modelCalls.map((c:{raw:string}) => JSON.parse(c.raw))
    assert.deepEqual(first,{name:'listTickets',args:{project:'PAY'}})
    assert.deepEqual(second,{name:'getTicket',args:{project:'PAY',id:'PAY-103'}})
    assert.deepEqual(third,{name:'finish',args:{}})
    assert.deepEqual(last,{done:2,blocked:['PAY-103']})
  }
  assert.deepEqual(b.steps,['model 1','tool listTickets','model 2','tool getTicket','model 3'])
  for (let i=0;i<4;i++) {
    assert.deepEqual(a.modelCalls[i].sent,b.modelCalls[i].sent)
    assert.deepEqual(a.modelCalls[i].schema,b.modelCalls[i].schema)
  }
  assert.equal(a.markdown,b.markdown)
}
if (import.meta.main) {
  checkFramework(process.argv[2] ?? 'lessons/024/observed.json')
  console.log('两版四次请求的消息、结构、读取路径和交付一致')
}
