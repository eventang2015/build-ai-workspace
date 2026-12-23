import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readParagraphs } from '../../workbench/word.mjs'
import dictionary from '../042/dictionary.json' with {type:'json'}

const file = readFileSync(new URL('PAY-v4.docx',import.meta.url))
const lines = await readParagraphs(file)
const risk = lines.find(s=>s.startsWith('T17 '))
const number = risk?.match(/\[(\d+)\]$/)?.[1]
assert.equal(number,'3')
const entry = lines.find(s=>s.startsWith('['+number+'] '))
assert.match(lines[0],/PAY 周报 · v4/)
assert.match(lines[1],/证据 C51/)
assert.match(entry,/T17-E1 v1 · 联调记录/)
assert.match(risk,/延期原因未核实/)
console.log('文件内',lines[0],lines[1],risk,entry)
const event = dictionary.evidence.find(r=>r.id==='T17-E1')
assert.equal(event.text,'T17 联调计划推迟。')
assert.ok(risk.startsWith(event.text))
console.log('另查字典',event.id,event.text)
