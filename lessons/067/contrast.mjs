import assert from 'node:assert/strict'
import { checkNote } from '../../src/note-check.ts'
import { notes, replay } from './sample.ts'
for (const [group,note,proposal] of [
  ['A',notes.ordinary,replay.ordinary],
  ['B',notes.mixed,replay.ordinary],
  ['C',notes.mixed,replay.mixed]
]) {
  let calls = 0
  const reads = []
  const engine = {mode:'fixed',invoke:async()=>({
    content:calls++?JSON.stringify({group:'测试组',date:'12月22日前'}):proposal,
    finish:'stop',usage:null
  })}
  const out = await checkNote(engine,note,()=>{},id=>{
    reads.push(id)
    assert.equal(id,'MIN')
    return {ref:{id,version:1,locator:'样本'},text:'PAY-103。测试组须在12月22日前提供脱敏回调样本。'}
  })
  const allowed = group!=='C'
  assert.deepEqual(reads,allowed?['MIN']:[])
  assert.equal(calls,allowed?2:1)
  assert.equal(out.verified,allowed)
  assert.equal(out.note.includes('[MIN v1]'),allowed)
  assert.deepEqual(out.trace,allowed?['minutes','read','checked']:['outside','blocked'])
  console.log(group,{reads,trace:out.trace,cited:out.verified})
}
