import assert from 'node:assert/strict'
import test from 'node:test'
import { bucket,rollout } from '../src/rollout.ts'
import manifest from '../lessons/095/registry.json' with {type:'json'}
import type { Demand } from '../src/gateway.ts'

const demand:Demand={kind:'weekly',scope:'team',policy:'adaptive',tokens:512,attempts:2}
const good=manifest.high.map(id=>({id,a:true,b:true}))
const input=[{role:'user' as const,content:'私有输入'}]
const allow=()=>{}
const measure=async()=>80
const answer={content:'程序检查',usage:{prompt_tokens:80,completion_tokens:10},finish:'stop'}
const send=async()=>answer
const ids=Array.from({length:100},(_,i)=>'id-'+i)
const b=ids.find(id=>bucket(id)<25)!
const a=ids.find(id=>bucket(id)>=25)!

test('095 配置加载与质量阻断独立，拒绝不全、重复或缺基线的对照',()=>{
  assert.throws(()=>rollout({...manifest,window:1024}),/运行环境/)
  for(const changed of [{model:''},{template:''},{percent:99},{candidate:{...manifest.candidate,seed:1}}]) {
    const r=rollout(manifest)
    assert.throws(()=>r.open({...manifest,...changed}),/加载失败/)
    assert.throws(()=>r.expand(good),/不允许/)
    assert.deepEqual(r.history().requests,[])
  }
  for(const pairs of [good.slice(1),[...good,good[0]!],good.map(row=>({...row,a:null as never}))]) {
    const r=rollout(manifest)
    r.open(manifest)
    assert.throws(()=>r.expand(pairs),/不完整/)
    assert.equal(r.history().mode,'blocked')
  }
})

test('095 按编号分流，发出前按实际消息计量，回退后同编号也使用旧模板',async()=>{
  const r=rollout(manifest)
  r.open(manifest)
  for(const id of [b,a,b]) {
    const prefix=id===b?manifest.candidate.prefix:''
    const inspect=async(messages:typeof input|{role:string,content:string}[])=>{
      assert.equal(messages.length,prefix?2:1)
      if(prefix) assert.equal(messages[0]!.content,prefix)
      return 80
    }
    const expected=id===b?manifest.candidate:manifest.stable
    await r.route(id,demand,allow,{measure:inspect,send:async(_,options)=>{
      assert.deepEqual(options.sample,{temperature:expected.temperature,seed:expected.seed,cachePrompt:false})
      return answer
    }}).invoke(input,{})
  }
  assert.deepEqual(r.expand(good.map((p,i)=>({...p,b:i>0}))),{stableMissed:0,missed:1,pass:false})
  assert.throws(()=>r.expand(good),/不允许/)
  r.restore()
  await r.route(b,demand,allow,{measure,send}).invoke(input,{})
  const {requests}=r.history()
  assert.deepEqual(requests.map(r=>r.version),['pay-b','pay-a','pay-b','pay-a'])
  assert.equal(requests[1]?.input,requests[3]?.input)
  assert.doesNotMatch(JSON.stringify(requests),/私有输入/)
  assert.throws(()=>bucket(''),/编号/)
})

test('095 切换时废弃旧调用，发送中切换也不返回旧答，额度与权限仍生效',async()=>{
  const r=rollout(manifest)
  r.open(manifest)
  const plan=r.route(b,demand,allow,{measure,send:async()=>{r.restore();return answer}})
  await assert.rejects(plan.invoke(input,{}),/已切换/)
  await assert.rejects(plan.invoke(input,{}),/已切换/)
  await assert.rejects(r.route(a,{...demand,tokens:40},allow,{measure,send}).invoke(input,{}),/额度不足/)
  await assert.rejects(r.route(a,demand,()=>{throw Error('撤权')},{measure,send}).invoke(input,{}),/撤权/)
  assert.equal(r.history().requests.length,1)
})

test('095 通过门槛才可以扩量，绝对漏报与相对退化都要查',async()=>{
  const r=rollout(manifest)
  r.open(manifest)
  assert.equal(r.expand(good).pass,true)
  await r.route(a,demand,allow,{measure,send}).invoke(input,{})
  assert.equal(r.history().requests[0]?.version,'pay-b')
  r.restore()
  r.open(manifest)
  assert.equal(r.expand(good.map(p=>({...p,a:false,b:false}))).pass,false)
})
