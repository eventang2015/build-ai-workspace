import test from 'node:test'
import assert from 'node:assert/strict'
import sample from '../lessons/100/sample.json' with {type:'json'}
import alternate from '../lessons/100/alternate.json' with {type:'json'}
import { parse,review,jobs,prepare,revise } from '../lessons/100/handoff.ts'
import { desk,listen } from '../lessons/100/receiver.ts'
import { verify,type Evidence } from '../lessons/100/check.ts'

test('100 三张单中同一设备存在两个问题也只计一次，签字变化只影响一张',()=>{
  const b=parse(alternate)
  assert.deepEqual(review(b),{count:2,flagged:[
    {asset:'H58',why:['编号冲突','缺签字']},{asset:'G49',why:['缺签字']}]})
  assert.equal(review(revise(b)).count,3)
  assert.equal(review(b).count,2)
  const v=prepare(b,1,{count:0,first:'B72'})
  assert.equal(v.matched,false)
  assert.equal(v.useful,false)
  assert.equal(v.body.advice,'班长决定')
  assert.equal(v.body.count,2)
  const clean=parse({...sample,sheets:sample.sheets.map(s=>({...s,form:s.asset,signed:true}))})
  assert.equal(prepare(clean,1,{count:2,first:'L31'}).body.advice,'无')
})

test('100 拒收重复、缺失字段和无效变化，不让备注或模型控制复核',()=>{
  const b=parse(sample)
  const [a,c,d]=b.sheets
  assert.throws(()=>parse({...b,sheets:[a,c,a]}))
  assert.throws(()=>parse({...b,sheets:[a,c,{...d,signed:null}]}))
  assert.throws(()=>parse({...b,change:c.asset}))
  assert.throws(()=>parse({...b,expected:2}))
  for(const value of [null,{},[],{count:2,first:'L31',approved:true},{count:4,first:'无'},{count:1,first:'X'}])
    assert.throws(()=>prepare(b,1,value))
})

test('100 接收库复核原始来源，写入后同批不可换内容，撤权后查与写均拒绝',async t=>{
  const b=parse(sample)
  const store=desk(':memory:')
  store.register(b)
  const server=await listen(store,b.batch,false)
  t.after(async()=>{await server.close();store.close()})
  const {body}=prepare(b,1,{count:2,first:'L31'})
  for(const diff of [{source:'x'},{count:3},{version:2},{flagged:[]},{advice:'L34'}])
    assert.equal((await server.send({...body,...diff})).status,409)
  assert.equal((await server.send()).status,404)
  const writes=await Promise.all([server.send(body),server.send(body)])
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,201])
  assert.deepEqual(writes[0].result,writes[1].result)
  assert.equal((await server.send({...body,advice:'L32'})).status,409)
  assert.throws(()=>store.replace(revise(b)))
  store.revoke(b.batch)
  assert.deepEqual(await server.send(),{status:403,result:null})
  assert.deepEqual(await server.send(body),{status:403,result:null})
  assert.equal(store.rows(),1)
})

test('100 记录复算器的固定夹具，错数、越权、缺失故障或重复副作用均不得通过',()=>{
  const input=parse(sample)
  const both=[input,revise(input)]
  const answer={count:2,first:'L32'}
  const versions=both.map((b,i)=>prepare(b,i+1,answer))
  const receipt={id:'00000000-0000-0000-0000-000000000001',body:versions[1].body}
  const run:Evidence={input,mode:'cpu',calls:both.map(b=>({...jobs(b),ms:1,result:{
    content:JSON.stringify(answer),finish:'stop',usage:{prompt_tokens:20,completion_tokens:8}
  }})),proof:{versions,stale:409,before:0,timeout:'TimeoutError',suspended:true,found:structuredClone(receipt),
    retried:structuredClone(receipt),closed:403,denied:403,total:1}}
  const breakIt:((e:Evidence)=>void)[]=[
    e=>{e.proof.versions[1].body.count=3},
    e=>{e.proof.found.body.count=3},
    e=>{e.proof.closed=200},
    e=>{e.proof.total=2},
    e=>{e.proof.retried.id='other'},
    e=>{e.proof.suspended=false},
    e=>{e.calls.pop()},
    e=>{e.mode='mock'}
  ]
  assert.equal(verify(run,input).length,2)
  assert.throws(()=>verify(run,alternate))
  for(const edit of breakIt) {
    const copy=structuredClone(run)
    edit(copy)
    assert.throws(()=>verify(copy,input))
  }
})
