import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const {rows}=JSON.parse(readFileSync('.local/chat.json','utf8'))
const a=rows[1], b=rows[3]
assert.equal(a.session.topic,b.session.topic)
assert.notEqual(a.session.user,b.session.user)
assert.deepEqual(b.messages.map(m=>m.role),['system','user'])

function replay(key) {
  const history=new Map([[key(a.session),a.messages.slice(1,-1)]])
  return [b.messages[0],...(history.get(key(b.session))??[]),b.messages.at(-1)]
}
const mixed=replay(s=>s.topic)
console.log('请求 A',a.session,'取历史的键',a.session.topic,a.messages)
console.log('请求 B',b.session,'取历史的键',b.session.topic,mixed)
if (process.argv.includes('--check')) {
  assert.notDeepEqual(mixed,b.messages)
  const safe=replay(s=>JSON.stringify([s.user,s.topic]))
  assert.deepEqual(safe,b.messages)
  console.log('改键后 B 的请求',safe)
}
