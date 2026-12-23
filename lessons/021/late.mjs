import assert from 'node:assert/strict'
import { Harness, Stopped } from '../../src/harness.ts'
import { localReader } from '../../src/tools.ts'

const start=performance.now(), events=[]
const mark=event=>events.push({ms:Math.round(performance.now()-start),event})
const read=localReader()
let unlock
const gate=new Promise(resolve=>{unlock=resolve})
let reads=0, late
const slow=action=>{
  reads++
  mark('已开始读取')
  late=gate.then(()=>read(action)).then(data=>{mark('工具返回');return data})
  return late
}
const guard=new Harness({timeoutMs:100})
try {
  guard.next()
  const waiting=guard.execute({name:'listTickets',args:{project:'PAY'}},slow)
  await assert.rejects(waiting,e=>e instanceof Stopped && e.message==='总时限已到')
  mark('宿主停止')
  assert.equal(reads,1)
  unlock()
  const rows=await late
  assert.ok(rows.some(r=>r.id==='PAY-103'))
  await assert.rejects(guard.execute({name:'getTicket',args:{project:'PAY',id:'PAY-103'}},slow),Stopped)
  assert.equal(reads,1)
  mark('后续派发被拒绝')
  console.table(events)
  assert.deepEqual(events.map(e=>e.event),['已开始读取','宿主停止','工具返回','后续派发被拒绝'])
} finally {unlock();guard.close()}
