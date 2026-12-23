import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const {panels,faults,cached}=doc.proof??doc
let index=panels.reduce((n,p)=>n+p.attempts.filter(a=>a.status==='complete').length,0)
for(const fault of faults){
  const start=index
  let used=0
  for(const a of fault.logs){
    assert.equal(a.externalBill,null)
    let reused=null
    if(a.status==='complete'){
      reused=cached[index]
      assert.ok(reused===null || (Number.isInteger(reused) && reused>=0 && reused<=a.input))
      assert.equal(a.input,a.measured)
      assert.ok(Number.isInteger(a.output) && a.output>0 && a.output<=a.cap)
      if(doc.calls){
        const {result,messages}=doc.calls[index]
        assert.deepEqual(messages,doc.calls[0].messages)
        assert.deepEqual([a.input,a.output,reused],[result.usage.prompt_tokens,result.usage.completion_tokens,
          result.usage.prompt_tokens_details?.cached_tokens??null])
      }
      used+=a.input+a.output
      index++
    }else{
      assert.ok(['budget','limited','unavailable'].includes(a.status))
      assert.deepEqual([a.input,a.output],[null,null])
    }
    if(fault.type==='unavailable') console.log(a.profile,a.status,a.measured,a.cap,a.input,reused,a.output)
  }
  assert.equal(index-start,fault.sent)
  if(fault.type==='unavailable'){
    assert.deepEqual(fault.logs.map(a=>a.status),['unavailable','complete'])
    console.log('LEDGER PASS',fault.logs.length,fault.sent,used)
  }
}
assert.equal(index,cached.length)
if(doc.calls) assert.equal(index,doc.calls.length)
