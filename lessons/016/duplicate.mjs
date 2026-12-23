import assert from 'node:assert/strict'
import { mkdirSync,writeFileSync } from 'node:fs'
import { readTickets } from '../../src/report.ts'
import { checkDraft } from '../../src/draft.ts'
import valid from './valid.json' with { type:'json' }

const rows=readTickets('lessons/000/pay.json')
assert.ok('markdown' in checkDraft(rows,JSON.stringify(valid)))
const bad=structuredClone(valid)
bad.items[1]={...bad.items[0]}
assert.equal(bad.done,bad.items.filter(i=>i.status==='已完成').length)
assert.ok(bad.items.every(i=>valid.items.some(x=>x.source===i.source)))
const raw=JSON.stringify(bad,null,2)
assert.deepEqual(checkDraft(rows,raw),{format:true,error:'来源错配或重复'})
mkdirSync('.local',{recursive:true})
writeFileSync('.local/duplicate.json',raw)
bad.items.splice(1,1)
assert.deepEqual(checkDraft(rows,JSON.stringify(bad)),{format:true,error:'工单遗漏'})
console.log('重复与遗漏均被识别，错稿保存在 .local/duplicate.json')
