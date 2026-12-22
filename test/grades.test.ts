import test from 'node:test'
import assert from 'node:assert/strict'
import { evidence,checks,manifest,schedule,assess,type Record82 } from '../lessons/082/score.ts'
import papers from '../lessons/082/papers.json' with {type:'json'}

const source=await evidence()
function fixture():Record82 {
  return {mode:'cpu',manifest:manifest(source.verified),
    calls:schedule(source.verified).map(job=>({...job,ms:1,
      result:{content:'{"score":2}',finish:'stop',usage:{prompt_tokens:10,completion_tokens:4}}}))}
}

test('082 固定全满分反例仍拦错数、错引和错责任方，准确改写可过',()=>{
  const rows=assess(fixture(),source)
  assert.deepEqual(rows.map(r=>r.decision),['复核通过','硬规则拒绝','语义拒绝','复核通过','硬规则拒绝'])
  assert.deepEqual(rows.filter(r=>r.disputed).map(r=>r.id),['P8','D6'])
  assert.deepEqual(rows[1].errors,['完成数错误'])
  assert.equal(rows[4].facts,true)
  assert.equal(rows[4].citation,false)
  assert.equal(checks(papers[3],{}).citation,false)
  assert.equal(checks({...papers[3],blocked:[]},source.refs).facts,false)
})

test('082 交接评委看不到生成方式、完成数和引用，不能用写法区分三份同句',()=>{
  const jobs=schedule(source.verified)
  assert.deepEqual(jobs[1].messages,jobs[3].messages)
  assert.deepEqual(jobs[1].messages,jobs[4].messages)
  for(const job of jobs) {
    const body=JSON.parse(job.messages[1].content)
    assert.deepEqual(Object.keys(body),['约定','交接句'])
    assert.equal(body.约定,source.verified)
    assert.ok(!JSON.stringify(job.messages).includes(job.id))
  }
})

test('082 逐行验证题目、推理结束状态、范围与完整性',()=>{
  const run=fixture()
  const broken=[
    (r:Record82)=>r.calls.pop(),
    (r:Record82)=>{r.calls[0]=r.calls[1]},
    (r:Record82)=>{r.calls[1].messages[0].content='改提示'},
    (r:Record82)=>{r.calls[1].result.finish='length'},
    (r:Record82)=>{r.calls[2].result.content='{"score":3}'},
    (r:Record82)=>{r.manifest='other'}
  ]
  for(const edit of broken) {
    const copy=structuredClone(run)
    edit(copy)
    assert.throws(()=>assess(copy,source))
  }
})
