import { writeFileSync } from 'node:fs'
import { build, selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { runTask } from '../../src/workspace.ts'
import { supplement } from '../../src/handoff.ts'
import choices from './passages.json' with {type:'json'}

const card = selectModel()
await withModel(card,async readyMs => {
  const start = performance.now()
  const {markdown} = await runTask({kind:'draft',sample:'pay'})
  if (!markdown) throw Error('未生成周报')
  const draftMs = Math.round(performance.now()-start)
  const results = []
  for (const passage of [...choices,undefined]) {
    const result = await supplement(markdown,passage)
    results.push({id:passage?.id ?? 'none',...result})
    console.log(passage?.id ?? 'none','原答',result.raw,'不符字段',result.errors,'核实后',result.markdown)
  }
  writeFileSync('.local/handoff.json',JSON.stringify({card,build,readyMs,temperature:0,
    maxTokens:128,draftMs,markdown,choices,results},null,2))
})
