import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { choose } from '../../src/skills.ts'

const moved=new Map()
for(const [name,version] of [['weekly',1],['weekly',2],['risk',1]]) {
  moved.set('v'+version+'/'+name+'.json',readFileSync(new URL('./'+name+'-'+version+'.json',import.meta.url),'utf8'))
}
const seen=[]
function load(file) {
  const key=file.replace(/^(weekly|risk)-(\d+)\.json$/,'v$2/$1.json')
  assert.ok(moved.has(key))
  seen.push(key)
  return moved.get(key)
}
const tools=['getTicket','listTickets','exportAll']
const other=(input,policy={},version)=>choose(input,tools,policy,version,load)
assert.equal(other('周报和风险 PAY-103'),undefined)
assert.equal(seen.length,0)
const risk=other('风险 PAY-103')
assert.deepEqual(risk,choose('风险 PAY-103',tools))
assert.deepEqual(risk.allowed,['getTicket'])
assert.deepEqual(other('风险 PAY-103',{allowed:[]}).allowed,[])
const first=other('周报')
assert.notEqual(other('周报',{},2).hash,first.hash)
assert.equal(other('周报',{},1).hash,first.hash)
assert.deepEqual(other('周报',{allowed:['listTickets']},1).allowed,['listTickets'])
console.log('实际加载路径',seen,'风险允许',risk.allowed,'周报已回到',first.version)
