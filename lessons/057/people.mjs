import assert from 'node:assert/strict'
import { evaluate } from './score.ts'
import data from './pairs.json' with {type:'json'}

const {people,overall,source} = evaluate(data)
assert.equal(source,'synthetic')
const table = people.map(p=>({
  person:p.person,manual:p.manual,assisted:p.ai,saved:p.manual-p.ai,
  wait:p.wait,rework:p.aiRework,takeover:p.takeover,
  failed:p.aiFailures.join(','),willing:'未询问'
}))
console.log('模拟记录，不能推断真人意愿')
console.table(table)
assert.equal(table.reduce((n,p)=>n+p.saved,0),overall.manual-overall.ai)
assert.equal(table.find(p=>p.person==='丙').saved,-350)
assert.equal(table.find(p=>p.person==='丁').failed,'S07')
