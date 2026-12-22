import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const rows=readFileSync(new URL('../087/dev.jsonl',import.meta.url),'utf8')
  .trim().split(/\r?\n/).slice(0,2).map(s=>JSON.parse(s) as {id:string,text:string})
assert.deepEqual(rows.map(d=>d.id),['DEV-001','DEV-002'])
const vocab=new Map<string,number>()
const sequences=rows.map(({id,text})=>{
  const ids=[...text].map(char=>{
    if(!vocab.has(char)) vocab.set(char,vocab.size+1)
    return vocab.get(char)!
  })
  return {id,text,ids}
})
console.log(JSON.stringify(sequences))
