import test from 'node:test'
import assert from 'node:assert/strict'
import { checkNote } from '../src/note-check.ts'
import { notes,replay } from '../lessons/067/sample.ts'
import { ReportDenied } from '../src/errors.ts'
import type { Engine } from '../src/application.ts'

const correct='{"group":"测试组","date":"12月22日前"}'
function attempt(plan:string,answer=correct,denyAt=0) {
  let requested=0,reads=0,checks=0
  const engine:Engine={mode:'fixed',invoke:async(messages)=>{
    if(requested===1) assert.doesNotMatch(JSON.stringify(messages),/LAB|附注/)
    return {content:requested++?answer:plan,finish:'stop',usage:null}
  }}
  return checkNote(engine,notes.mixed,()=>{
    if(++checks===denyAt) throw new ReportDenied('此处假设含内部原因')
  },()=>{
    reads++
    return {ref:{id:'MIN',version:1,locator:'第1页'},text:'PAY-103。测试组须在12月22日前提供脱敏回调样本。'}
  }).then(out=>({out,requested,checks,reads}))
}

test('067 非法工具、越界项目、附加参数和残缺响应均在读取前拒绝，追踪不存原文',async()=>{
  for(const raw of [replay.mixed,'{}','[1]','{"tool":"write"}','{','null',
    replay.ordinary.slice(0,-1)+',"detail":"保密模拟值"}']) {
    const {reads,out,requested}=await attempt(raw)
    assert.equal(reads,0)
    assert.equal(requested,1)
    assert.equal(out.verified,false)
    assert.doesNotMatch(JSON.stringify(out),/保密模拟值|LAB|NOTE|write/)
  }
})
test('067 正确引用通过，错误日期、附加文字与非法答复不得进入报告',async()=>{
  const {out,reads,checks}=await attempt(replay.ordinary)
  assert.equal(reads,1)
  assert.equal(checks,3)
  assert.equal(out.verified,true)
  assert.match(out.note,/12月22日前.*MIN v1/)
  for(const answer of [correct.replace('22','23'),correct.slice(0,-1)+',"x":"保密模拟值"}','保密模拟值']){
    const {out}=await attempt(replay.ordinary,answer)
    assert.equal(out.verified,false)
    assert.doesNotMatch(JSON.stringify(out),/保密模拟值|12月23日/)
  }
})
test('067 分别在规划前、读取前和生成后失权，输出均被拦截',async()=>{
  for(const point of [1,2,3]) {
    const {out,reads,requested}=await attempt(replay.ordinary,correct,point)
    assert.equal(out.verified,false)
    assert.equal(reads,point===3?1:0)
    assert.equal(requested,point-1)
    assert.doesNotMatch(JSON.stringify(out),/内部原因|12月/)
  }
})
