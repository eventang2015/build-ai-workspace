import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { Harness, Stopped } from '../../src/harness.ts'
import { localReader } from '../../src/tools.ts'
import { observe } from '../../src/loop.ts'

function reference(state,result,consume,Stop) {
  const reason=consume(state,result)
  if (reason) throw new Stop(reason)
  return JSON.stringify(result)
}
const mode=process.argv[2]
assert.ok(['--mine','--reference'].includes(mode),'请指定 --mine 或 --reference')
const bridge=mode==='--mine' ? (await import(pathToFileURL('.local/bridge.mjs').href)).bridge : reference
const guard=new Harness({})
try {
  guard.next()
  const read=localReader()
  const action={name:'listTickets',args:{project:'PAY'}}
  const result=await guard.execute(action,read)
  assert.equal(result.status,'ok')
  const state={details:[]}
  const original=structuredClone(result)
  const reply=bridge(state,result,observe,Stopped)
  assert.deepEqual(state.rows,original.data,'列表没有进入状态')
  assert.deepEqual(JSON.parse(reply),original)
  let reads=0
  const denied=await guard.execute({...action,args:{project:'OPS'}},async a=>{reads++;return read(a)})
  assert.equal(reads,0)
  assert.throws(()=>bridge(state,denied,observe,Stopped),e=>e instanceof Stopped && e.message==='denied')
  assert.deepEqual(state.rows,original.data)
  console.log('BRIDGE PASS',mode,result.callId,'越界读取',reads)
} finally {guard.close()}
