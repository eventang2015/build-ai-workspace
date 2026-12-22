import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { ports } from './publication-ports.mjs'

for(const name of ['grant','notice']) test(name+' 取消先于预留、重复与迟到请求',async()=>{
  const peer=await ports(':memory:')
  try {
    const call=peer[name],item={id:randomUUID(),digest:'a'.repeat(64)}
    assert.equal(await call(item),null)
    await assert.rejects(call(item,'confirm'),/409/)
    const closed=await call(item,'cancel')
    assert.equal(closed.correction,null)
    for(const action of ['try','confirm','direct']) await assert.rejects(call(item,action),/409/)
    assert.deepEqual(await call(item,'cancel'),closed)
    const next={...item,id:randomUUID()}
    assert.equal((await call(next,'try')).revision,0)
    await assert.rejects(call({...next,digest:'b'.repeat(64)},'confirm'),/409/)
    const [a,b]=await Promise.all([call(next,'confirm'),call(next,'confirm')])
    assert.equal(a.revision,1)
    assert.ok(a.receipt)
    assert.deepEqual(a,b)
    assert.deepEqual(await call(next,'try'),a)
    const stopped=await call(next,'cancel')
    assert.deepEqual(await call(next,'cancel'),stopped)
    assert.equal(stopped.receipt,a.receipt)
    assert.equal(!!stopped.correction,name==='notice')
    assert.deepEqual(stopped.steps,['try','confirm','cancel'])
  } finally {await peer.close()}
})
