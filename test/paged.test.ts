import test from 'node:test'
import assert from 'node:assert/strict'
import { issues } from '../lessons/078/launch.ts'
import { collect,paged,type Boundary } from '../src/paged.ts'
import { demoSession,dispatch,ticketStore } from '../src/tools.ts'

test('078 工具按快照清单去重，新增工单仅在下一次查询可见',async t=>{
  const api=await issues(':memory:','append')
  t.after(api.close)
  const current=await collect(api.source)
  assert.equal(current.log.watermark,4)
  assert.deepEqual(current.log.pages,[['PAY-101','PAY-102'],['PAY-102','PAY-103']])
  assert.equal(current.log.duplicates,1)
  assert.deepEqual(current.rows?.map(t=>({id:t.id,status:t.status})),ticketStore().listTickets())
  const next=await collect(api.source)
  assert.equal(next.log.watermark,5)
  assert.deepEqual(next.rows?.map(r=>r.id),['PAY-101','PAY-102','PAY-103','PAY-104'])
})

test('078 水位不一致、静默缺行、同号冲突与未知状态都不能交付局部结果',async()=>{
  for(const [trial,problem] of [['drift','水位变化'],['gap','缺少工单'],['conflict','同号内容冲突'],['unknown','状态未映射']] as const) {
    const api=await issues(':memory:',trial)
    try {
      const result=await collect(api.source)
      assert.equal(result.log.problem,problem)
      assert.equal(result.rows,null)
      if(trial==='unknown') assert.deepEqual(result.log.unknown,['PAY-105'])
    } finally {await api.close()}
  }
})

test('078 宿主拒绝跨项目，服务拒绝无凭据读取和写入，工具不返回限制行',async t=>{
  const api=await issues(':memory:')
  t.after(api.close)
  const log:Boundary[]=[]
  const read=paged(api.source,b=>log.push(b))
  const result=await dispatch(demoSession,{name:'listTickets',args:{project:'OPS'}},read)
  assert.equal(result.status,'denied')
  assert.deepEqual(log,[])
  const res=await dispatch(demoSession,{name:'getTicket',args:{project:'PAY',id:'PAY-909'}},read)
  assert.equal(res.status,'empty')
  assert.doesNotMatch(JSON.stringify({log,res}),/KITE|restricted/)
  assert.equal((await collect({...api.source,key:'invalid'})).log.problem,'HTTP 403')
  const url='http://127.0.0.1:'+api.source.port+'/projects/PAY/tickets'
  const post=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+api.source.key}})
  assert.equal(post.status,405)
  assert.doesNotMatch(await post.text(),/PAY-909|KITE/)
})

test('078 末页超时不降级成本地三张工单，下一次查询重新取得完整清单',async t=>{
  const api=await issues(':memory:','timeout')
  t.after(api.close)
  const log:Boundary[]=[]
  const read=paged(api.source,b=>log.push(b))
  const list={name:'listTickets',args:{project:'PAY'}} as const
  const failed=await dispatch(demoSession,list,read)
  assert.equal(failed.status,'fault')
  assert.equal(log[0].problem,'请求超时')
  assert.equal(log[0].unique,2)
  assert.deepEqual(await read(list),ticketStore().listTickets())
  assert.equal(log[1].problem,null)
})
