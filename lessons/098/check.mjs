import assert from 'node:assert/strict'
import { ReadableStream } from 'node:stream/web'
import { read,delayed } from './stream.mjs'

export function fixture(text) {
  const bytes=new TextEncoder().encode(text)
  return new ReadableStream({start(c) {
    for(const b of bytes) c.enqueue(new Uint8Array([b]))
    c.close()
  }})
}

const data=value=>'data: '+JSON.stringify(value)+'\n\n'
export const example=data({choices:[{delta:{role:'assistant'}}]})+
  data({choices:[{delta:{content:'完成'}}]})+data({choices:[{finish_reason:'stop'}]})+
  data({choices:[],usage:{prompt_tokens:8,completion_tokens:2}})+'data: [DONE]\n\n'
export async function check() {
  const parsed=await read(fixture(example),performance.now())
  assert.equal(parsed.result.content,'完成')
  await assert.rejects(read(fixture(example.replace('[DONE]','{}')),performance.now()),/缺少完整/)
  await assert.rejects(read(fixture(example.replace('stop','length')),performance.now()),/缺少完整/)
  const slow=await delayed(fixture(example),performance.now())
  assert.ok(slow.timeoutAt>0)
  assert.deepEqual(slow.result,parsed.result)
  const joined=await delayed(new Response(example).body,performance.now())
  assert.ok(joined.timeoutAt>0)
  assert.deepEqual(joined.result,parsed.result)
}
if(import.meta.main) {await check();console.log('STREAM PASS')}
