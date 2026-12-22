import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { byRule, replay, scorer } from '../../src/rerank.ts'
import { batches, current, query } from './sample.ts'

const mode = process.argv[2] ?? 'recorded'
if (!['recorded','local','rules'].includes(mode)) throw Error('请选择 recorded、local 或 rules')
const source = mode==='local'?'.local/reranker.json':'lessons/033/scores.json'
const record = mode==='rules'?null:JSON.parse(readFileSync(source,'utf8'))
if (mode!=='rules' && (record?.query!==query || !isDeepStrictEqual(record.scorer,scorer) ||
    !Array.isArray(record.results) || record.results.length!==2)) throw Error('问题、模型或组数不符')

const results = []
for (const {items,removed,recall,total} of await batches()) {
  const rules = byRule(query,items,current)
  const fused = items.map(({chunk,score})=>({key:chunk.key,score,text:chunk.text}))
  console.log(removed?'撤回后':'保留纪要','并集',total,'取',items.length,recall?'目标在候选内':'召回失败')
  console.log('融合')
  console.table(fused)
  console.log('规则')
  console.table(rules)
  if (record) {
    const group = record.results.find((r:{removed:boolean})=>r.removed===removed)
    if (!group) throw Error('缺少对应实验组')
    const model = replay(query,items,current,group)
    console.log('重排分数复算',mode)
    console.table(model)
    results.push({removed,recall,total,fused,rules,model})
  } else results.push({removed,recall,total,fused,rules})
}
mkdirSync('.local',{recursive:true})
writeFileSync('.local/rank-'+mode+'.json',JSON.stringify({query,mode,results},null,2)+'\n')
