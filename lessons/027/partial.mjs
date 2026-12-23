import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { withModel } from '../../scripts/session.ts'
import { selectModel } from '../../scripts/local.ts'
import { supplement,verify,binding } from '../../src/handoff.ts'

const passage={project:'PAY',id:'M3',text:'PAY-103。测试组须提供脱敏回调样本。'}
const partial={blocked:'PAY-103',owner:'测试组',due:'未核实',source:'M3'}
const errors=verify(passage,JSON.stringify(partial))
assert.deepEqual(errors,['owner','source'])
console.log('人工部分答案与当前规则的差异',errors)
assert.deepEqual(binding(passage),{owner:'未核实',due:'未核实',source:'无'})
const {markdown}=JSON.parse(readFileSync('.local/handoff.json','utf8'))
const card=selectModel()
await withModel(card,async()=>{
  const result=await supplement(markdown,passage)
  console.log('原答',result.raw,'差异',result.errors,'交付',result.markdown)
  assert.match(result.markdown,/交样责任：未核实 · 期限：未核实/)
  writeFileSync('.local/partial.json',JSON.stringify({card,passage,result},null,2))
})
