import assert from 'node:assert/strict'
import test from 'node:test'
import { gateway,type Demand } from '../src/gateway.ts'
import { ReportDenied } from '../src/errors.ts'

const input=[{role:'user' as const,content:'私有输入 不得进入记录'}]
const base:Demand={kind:'chat',scope:'sample',policy:'adaptive',tokens:500,attempts:2}
const measure=async()=>80
const result={content:'仅作程序测试',usage:{prompt_tokens:80,completion_tokens:10},finish:'stop'}
const allow=()=>{}

test('084 限流只在明确未发时回退，仍用原消息，复算预算，敏感任务只认 full',async()=>{
  let count=0
  const send:typeof import('../src/model.ts').complete=async data=>{
    assert.deepEqual(data,input)
    count++
    return result
  }
  const sample=gateway(base,allow,{measure,send,simulate:p=>p==='compact'?'limited':undefined})
  await sample.invoke(input,{})
  assert.equal(sample.remaining(),410)
  assert.deepEqual(sample.logs.map(l=>l.status),['limited','complete'])
  assert.ok(!JSON.stringify(sample.logs).includes('私有输入'))
  const secured=gateway({...base,scope:'restricted'},allow,{measure,send,simulate:()=> 'unavailable'})
  await assert.rejects(secured.invoke(input,{}),/可用配置不足/)
  assert.deepEqual(secured.logs.map(l=>l.profile),['full'])
  assert.equal(count,1)
})

test('084 授权变化、额度不足或尝试耗尽均不发，不能删除输入来适配',async()=>{
  let sent=0,ok=true
  const send=async()=>{sent++;return result}
  const check=()=>{if(!ok)throw new ReportDenied()}
  const revoked=gateway(base,check,{measure,send,simulate:()=>{ok=false;return 'limited'}})
  await assert.rejects(revoked.invoke(input,{}),ReportDenied)
  const last=gateway({...base,attempts:1},allow,{measure,send,simulate:()=> 'limited'})
  await assert.rejects(last.invoke(input,{}),/可用配置不足/)
  const low=gateway({...base,tokens:143},allow,{measure,send})
  await assert.rejects(low.invoke(input,{}),/额度不足/)
  assert.equal(low.logs[0].status,'budget')
  const large=gateway({...base,tokens:5000},allow,{measure:async()=>2100,send})
  await assert.rejects(large.invoke(input,{}),/可用配置不足/)
  assert.equal(sent,0)
})

test('084 发送后超时、未知耗用、截断和撤权均不切配置',async()=>{
  for(const failure of ['timeout','unknown','length','deny']) {
    let sent=0,ok=true
    const route=gateway(base,()=>{if(!ok)throw new ReportDenied()},{measure,send:async()=>{
      sent++
      if(failure==='timeout') throw Error('响应不明')
      if(failure==='deny') ok=false
      return {...result,usage:failure==='unknown'?null:result.usage,finish:failure==='length'?'length':'stop'}
    }})
    await assert.rejects(route.invoke(input,{}),failure==='deny'?ReportDenied:/响应不明|用量不符/)
    assert.equal(sent,1)
    assert.equal(route.logs.length,1)
    assert.equal(route.logs[0].status,'sent')
    assert.equal(route.remaining(),failure==='deny'?410:356)
  }
})
