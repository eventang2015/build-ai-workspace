import assert from 'node:assert/strict'
import { rewrite, differences } from '../../src/wording.ts'
import { preview } from '../../src/editions.ts'

// 固定格式的内存样本，只验证结构规则，不写入工作台。
const before = {project:'PAY',author:'林',snapshot:'演练',draft:'sample01',version:4,
  sections:['摘要','风险','已完成','下周计划'].map(title=>({title,
    facts:[{text:'待核实',ref:{id:'S',version:1,locator:'示例'}}]})),
  note:'林根据事件、工单和资料整理，陈复核。'}
const choices = ['依据事件、工单和资料，由林整理、陈复核。','依据事件、工单和资料，由陈整理、林复核。']
console.log('原句',before.note)
for (const sentence of choices) {
  const candidate = rewrite(before,sentence)
  const changed = differences(before,candidate)
  assert.deepEqual(changed,['sources'])
  assert.deepEqual(preview(candidate).references,preview(before).references)
  console.log('结构通过，待人工判定',changed,candidate.note)
}
assert.throws(()=>rewrite(before,choices[1].replace('资料','')),/请保留原文/)
assert.equal(before.version,4)
