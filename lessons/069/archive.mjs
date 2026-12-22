import assert from 'node:assert/strict'
import { initRecall,remember,recall } from '../../src/semantic.ts'
import { registerBatch } from '../../src/lineage.ts'
import { original } from '../../src/selection.ts'
import { nearest } from '../../src/vector.ts'
import { team } from '../../src/library.ts'
import { member } from '../../src/team.ts'
import { recipients } from '../../src/approval.ts'

export async function request(site,token,path,body) {
  const response=await fetch(site.origin+'/api/'+path,{redirect:'error',method:body?'POST':'GET',
    headers:{Origin:site.origin,'Content-Type':'application/json','Idempotency-Key':'lineage',
      ...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined})
  return {status:response.status,body:await response.json()}
}

export async function login(site,handle) {
  const r=await request(site,null,'login',{handle,password:site.codes.get(handle)})
  assert.equal(r.status,201)
  return r.body.token
}

const owner={user:'林',project:'PAY'}
export const memoryQuery='PAY-103 脱敏回调样本的交付约定，测试组，12月22日前'
export async function createBatch(site,encode) {
  const {db}=site
  const a=await login(site,'author')
  const b=await login(site,'member')
  const post=async(token,path,body)=>{
    const response=await request(site,token,path,body)
    assert.equal(response.status,201,path)
    return response.body
  }
  // 真实生成、复核、六人收件。只登记原有周报的位置和摘要，不再复制周报正文。
  const task=(await post(a,'tasks',{project:'PAY',documents:['MIN']})).id
  const {digest}=await post(a,'tasks/'+task+'/v4',{note:'本期周报引用了联调纪要。'})
  const comment=await post(a,'threads/'+task+'/4/comments',{block:'risk',body:'核对来源和接收人。'})
  const assignment=await post(a,'comments/'+comment.id+'/assign',{user:'陈'})
  const approved={digest,confirm:true,recipients}
  await post(b,'comments/'+comment.id+'/approve',{...approved,assignment:assignment.id})
  const receipt=await post(a,'tasks/'+task+'/v4/deliver',approved)
  assert.equal((await request(site,b,'deliveries/'+receipt.id)).status,200)

  const subject=member(db,a,'PAY')
  assert.deepEqual(subject,owner)
  const minutes=original(db,subject,'MIN'),requirements=original(db,subject,'REQ')
  const minute='PAY-103。测试组须在12月22日前提供脱敏回调样本。'
  const refund='退款记录必须附原始订单号及退款状态。退款接口与回调样本分开验收。'
  async function find(id,quote) {
    const size=Number(db.prepare('SELECT count(*) AS n FROM chunks WHERE id=? AND version=1').get(id).n)
    const hits=nearest(db,{...team,ids:[id]},await encode(quote),size)
    const item=hits.find(h=>h.chunk.text.trim()===quote)
    assert.ok(item,'没有取到预期原句 '+id)
    return item.chunk
  }
  const x=await find('MIN',minute),y=await find('REQ',refund)
  initRecall(db)
  const memory=await remember(db,subject,{kind:'fact',ref:x.key},Date.now()+86400000,encode)
  const found=await recall(db,subject,memoryQuery,encode)
  assert.ok(found.ids.includes(memory))
  const chat=(question,chunk)=>[
    {role:'user',content:question},{role:'assistant',content:chunk.text+' ['+chunk.key+']'}]
  const m=chat('谁应在何时交样？',x)
  const r=chat('退款记录要附什么？',y)
  const contents={MIN:JSON.stringify(minutes),'minute-index':JSON.stringify(x),
    'minute-memory':JSON.stringify({memory,ref:x.key}),'minute-history':JSON.stringify(m),
    'minute-context':JSON.stringify({messages:m,ref:x.key}),'minute-brief':m[1].content,
    weekly:JSON.stringify({task,delivery:receipt.id,digest}),
    REQ:JSON.stringify(requirements),'refund-index':JSON.stringify(y),
    'refund-history':JSON.stringify(r),'refund-context':JSON.stringify({messages:r}),
    'refund-brief':r[1].content,joint:[m[1].content,r[1].content].join('\n')}
  registerBatch(db,contents)
  return {a,b,task,receipt,memory}
}
