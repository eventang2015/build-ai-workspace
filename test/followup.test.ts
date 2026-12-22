import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { reviewSample } from '../lessons/075/sample.ts'
import { initFollowups,followup,act,Uncertain } from '../src/followup.ts'
import { ReportDenied } from '../src/errors.ts'
import { VersionConflict } from '../src/wording.ts'
import { recipients } from '../src/approval.ts'
import { advance } from '../src/workflow.ts'

async function setup(t:{after:(fn:()=>void)=>void}) {
  const {db,a,b,id,start}=await reviewSample(t)
  initFollowups(db)
  const base={version:4,digest:start.digest}
  advance(db,a,id,{...base,id:'request',action:'submit'})
  assert.throws(()=>followup(db,a,id),ReportDenied)
  advance(db,b,id,{...base,id:'ok',action:'approve',confirm:true,recipients})
  const {approval,title}=followup(db,a,id)
  const create={...base,approval,title,confirm:true,target:'PAY'}
  const never=async()=>assert.fail('不应访问接收端')
  const first=await act(db,a,id,{...create,action:'propose',operation:null},never)
  const send={...create,operation:first.order!.operation,action:'create'}
  const approve={...send,action:'approve'}
  const receipt={target:send.target,operation:send.operation,title,ticket:'PAY-F1',receipt:randomUUID()}
  return {db,a,b,id,send,approve,receipt,never}
}

test('080 周报批准不授权创建，改项目必须另审且旧操作不能执行',async t=>{
  const {db,a,b,id,send,approve,never}=await setup(t)
  await assert.rejects(act(db,a,id,send,never),ReportDenied)
  await assert.rejects(act(db,a,id,approve,never),ReportDenied)
  await act(db,b,id,approve,never)
  await assert.rejects(act(db,b,id,send,never),ReportDenied)
  for(const extra of [{title:'变化'},{version:5},{target:'PAY-QA'},{confirm:false}])
    await assert.rejects(act(db,a,id,{...send,...extra},never),VersionConflict)
  const changed=await act(db,a,id,{...send,target:'PAY-QA',action:'propose'},never)
  assert.equal(changed.order?.state,'proposed')
  assert.notEqual(changed.order?.operation,send.operation)
  await assert.rejects(act(db,a,id,send,never),VersionConflict)
})

test('080 先登记发送，再查原号，并发点击与回执丢失均不重复提交',async t=>{
  const {db,a,b,id,send,approve,receipt,never}=await setup(t)
  await act(db,b,id,approve,never)
  const methods:string[]=[]
  const one=act(db,a,id,send,async(op,body)=>{
    assert.equal(op,send.operation)
    methods.push(body?'POST':'GET')
    if(body) throw new Uncertain()
    return receipt
  })
  await act(db,a,id,send,never)
  assert.equal((await one).order?.receipt,receipt.receipt)
  assert.equal((await act(db,a,id,send,never)).order?.state,'done')
  assert.deepEqual(methods,['POST','GET'])
})

test('080 其他操作的回执不能确认成功，查询仍不确定时保留人工核实',async t=>{
  const {db,a,b,id,send,approve,receipt,never}=await setup(t)
  await act(db,b,id,approve,never)
  const bad=await act(db,a,id,send,async()=>({...receipt,operation:randomUUID()}))
  assert.equal(bad.order?.state,'manual')
  await act(db,a,id,send,never)
  const check={...send,action:'check'}
  const pending=await act(db,a,id,check,async(_,body)=>{
    assert.equal(body,undefined)
    throw new Uncertain()
  })
  assert.equal(pending.order?.state,'manual')
  assert.equal(pending.order?.receipt,null)
  assert.equal((await act(db,a,id,check,async()=>receipt)).order?.state,'done')
})

test('080 复核资格变化后批准失效',async t=>{
  const {db,a,b,id,send,approve,never}=await setup(t)
  await act(db,b,id,approve,never)
  db.exec("UPDATE reviewers SET active=0,revision=revision+1 WHERE user='陈'")
  await assert.rejects(act(db,a,id,send,never),ReportDenied)
})
