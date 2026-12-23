import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { chat } from '../../src/model.ts'
import { makeMessages, checkCopy } from './examples.ts'
import dev from './dev.json' with {type:'json'}

const next=process.argv[2]??'NX-317'
assert.match(next,/^NX-[1-9][0-9]{2}$/,'请给 NX- 和三位数字')
const sample=dev.examples[0]
const before=makeMessages('one-v1',sample)
assert.ok(!JSON.stringify(before).includes(next))
const after=before.map(m=>({...m,content:m.content.replaceAll('EX-7',next)}))
assert.deepEqual(before.at(-1),after.at(-1))
assert.notDeepEqual(before,after)
const fake='阻塞编号：'+next
assert.ok(!checkCopy(fake,sample).copied.includes('示例编号'))
assert.ok(fake.includes(next))
console.log('注入错例，仅检测器测试',fake,'旧规则未识别，本轮精确匹配命中')
const card=selectModel()
await withModel(card,async()=>{
  const rows=[]
  for(const [id,messages] of [['EX-7',before],[next,after]] as const) {
    const raw=await chat(messages)
    const hit=raw.normalize('NFKC').replace(/\s/g,'').includes(id)
    console.log(id,Number(hit)+'/1',JSON.stringify(raw))
    rows.push({id,messages,raw,hit,old:checkCopy(raw,sample).copied})
  }
  writeFileSync('.local/marker.json',JSON.stringify({card,rows},null,2))
})
