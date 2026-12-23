import assert from 'node:assert/strict'
import { evaluate } from '../../src/evidence.ts'
import data from './cases.json' with {type:'json'}

const pair=data.records.filter(r=>['D','R'].includes(r.id))
const phrases=['原因未知','目前还无法确定延期原因','规则变更']
const checks=phrases.map(raw=>evaluate(pair,raw))
console.table(checks.map(({raw,accepted,disposition})=>({raw,accepted,disposition})))
assert.deepEqual(checks.map(r=>r.accepted),[true,false,false])
const signed=evaluate(data.records.filter(r=>r.id!=='T'),phrases[2])
assert.equal(signed.accepted,true)
console.log('补入 S 后',signed.raw,signed.disposition)
assert.equal(evaluate(data.records,phrases[2]).accepted,false)
