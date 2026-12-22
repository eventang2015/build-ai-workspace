import test from 'node:test'
import assert from 'node:assert/strict'
import { consume } from '../workbench/client/stream.mjs'

function frame(seq,step) {
  return 'id: '+seq+'\ndata: '+JSON.stringify({seq,step})+'\n\n'
}
function bytes(...parts) {
  return new ReadableStream({
    start(controller) {
      for(const part of parts) controller.enqueue(Buffer.from(part))
      controller.close()
    }
  })
}

test('049 半行、重复和多条合并，重连游标以后的事件只显示一次',async()=>{
  const seen=[]
  const b=frame(2,'tickets')
  const stream=bytes(frame(1,'registered')+b.slice(0,9),b.slice(9)+b+frame(3,'cancelled'))
  assert.equal(await consume(stream,1,e=>seen.push(e.seq)),'cancelled')
  assert.deepEqual(seen,[2,3])
})

test('049 拒绝缺号、编号不符和没收到结束事件的流',async()=>{
  const add=()=>assert.fail('坏事件不得进入进度条')
  await assert.rejects(consume(bytes(frame(3,'ready')),1,add),/不连续/)
  await assert.rejects(consume(bytes(frame(1,'tickets').replace('id: 1','id: 2')),1,add),/编号不符/)
  await assert.rejects(consume(bytes(frame(2,'ready').slice(0,-1)),1,add),/连接中断/)
})
