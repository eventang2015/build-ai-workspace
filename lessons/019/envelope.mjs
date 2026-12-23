import assert from 'node:assert/strict'
import { demoSession, dispatch, localReader } from '../../src/tools.ts'

const proposal={name:'getTicket',args:{project:'PAY',id:'PAY-103'}}
const text={content:JSON.stringify(proposal)}
function native(args) {
  return {tool_calls:[{id:'case-19',type:'function',
    function:{name:proposal.name,arguments:JSON.stringify(args)}}]}
}
const read=localReader()
for (const [mode,message,expected] of [
  ['application',text,1],['native',text,0],['native',native(proposal.args),1],
  ['native',native({...proposal.args,project:'OPS'}),0]
]) {
  const calls=message.tool_calls
  const call=calls?.length===1 ? calls[0] : undefined
  let action
  if (mode==='application') action=JSON.parse(message.content)
  else if (call?.id && call.type==='function') {
    action={name:call.function.name,args:JSON.parse(call.function.arguments)}
  }
  let reads=0
  const result=await dispatch(demoSession,action,async req=>{
    reads++
    return read(req)
  })
  console.log(mode,action,result.status,'读取',reads)
  assert.equal(reads,expected)
  assert.equal(result.status,expected?'ok':'denied')
  if(expected) assert.equal(result.data.id,'PAY-103')
}
