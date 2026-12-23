import assert from 'node:assert/strict'
import { draftFrom } from '../../src/loop.ts'
import { dispatch, demoSession, localReader, ticketStore } from '../../src/tools.ts'
import data from './observed.json' with {type:'json'}

for(const row of data.results) {
  const trace=structuredClone(row.trace)
  const rows=trace[0].result.data
  const last=trace.at(-1).answer
  delete trace[0].result
  assert.equal(draftFrom({rows:trace[0].result?.data,details:[]},last),undefined)
  const missing=rows.some(r=>r.status==='阻塞')
  assert.equal(JSON.parse(trace[1].raw).name,missing?'getTicket':'finish')
  assert.equal(Boolean(draftFrom({rows,details:[]},last)),!missing)
  console.log(row.mode,'删去观察后拒绝。恢复列表后的下一步',JSON.parse(trace[1].raw).name)
}
const empty=await dispatch(demoSession,{name:'listTickets',args:{project:'PAY'}},localReader(ticketStore([])))
assert.equal(empty.status,'empty')
console.log('真空列表',empty.status)
