import assert from 'node:assert/strict'
import { consume } from '../../workbench/client/stream.mjs'

const steps = ['registered','tickets','retrieval','writing','verify','ready']
const [a,b,c,d,e,f] = steps.map((step,i)=>
  'id: '+(i+1)+'\ndata: '+JSON.stringify({seq:i+1,step})+'\n\n')
function bytes(...parts) {
  return new ReadableStream({start(out) {
    for (const part of parts) out.enqueue(Buffer.from(part))
    out.close()
  }})
}
const seen = []
const cursors = []
function connect(...parts) {
  const after = seen.at(-1) ?? 0
  cursors.push(after)
  console.log('游标',after,'分块',parts.map(p=>Buffer.byteLength(p)))
  return consume(bytes(...parts),after,event=>{
    console.log('新增',event.seq,event.step)
    seen.push(event.seq)
  })
}
await assert.rejects(connect(a+b.slice(0,9)),/连接中断/)
await assert.rejects(connect(a+b+c.slice(0,8),c.slice(8)+d.slice(0,-1)),/连接中断/)
assert.equal(await connect(c+d,e+f),'ready')
assert.deepEqual(cursors,[0,1,3])
assert.deepEqual(seen,[1,2,3,4,5,6])
await assert.rejects(consume(bytes(e),3,()=>assert.fail('跳号不应显示')),/不连续/)
