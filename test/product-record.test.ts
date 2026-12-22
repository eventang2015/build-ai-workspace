import test from 'node:test'
import assert from 'node:assert/strict'
import record from '../lessons/052/observed.json' with {type:'json'}

test('052 独立复算保留的走查记录，验收脚本仍需另跑',()=>{
  const {first,second,paper}=record
  assert.ok(record.restarted)
  assert.deepEqual(record.errors,[])
  assert.deepEqual(record.blocked,['probe','probe'])
  assert.equal(first.calls.length,4)
  assert.equal(second.calls.length,0)
  const old=JSON.stringify(first.calls[1].messages)
  assert.ok(old.includes('顺序偏好')&&old.includes('ZX29'))
  const next=JSON.stringify(first.calls.slice(2))
  assert.doesNotMatch(next,/顺序偏好|ZX29/)
  assert.match(next,/RV84/)
  assert.deepEqual(first.receipts,second.receipts)
  assert.equal(first.receipts.length,1)
  const [receipt]=first.receipts
  assert.equal(receipt.version,4)
  assert.deepEqual(first.inbox,second.inbox)
  assert.deepEqual(first.inbox.map(i=>i.user).sort(),['陈','周','吴','许','何','赵'].sort())
  assert.ok(first.inbox.every(i=>i.delivery===receipt.id))
  assert.equal(first.vectors.length,2)
  assert.deepEqual(first.vectors,second.vectors)
  assert.ok(paper.includes('内容摘要 '+receipt.digest.slice(0,16)))
  for(const marker of ['首次完成12项','延期原因未核实','RV84'])
    assert.ok(paper.some(line=>line.includes(marker)))
  assert.doesNotMatch(paper.join(''),/ZX29/)
})
