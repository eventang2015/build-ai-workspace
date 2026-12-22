import { peakBytes } from '../../scripts/peak.ts'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel, build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { complete } from '../../src/model.ts'
import { measureChat, properties } from '../../src/tokenizer.ts'
import { countWeek, week, weekMessages, deliverWeek } from '../../src/weekly.ts'
import rows from './events.json' with {type:'json'}

const args=process.argv.slice(2)
if(args.length && args.join(' ')!=='--count') throw Error('仅支持 --count')
const t=countWeek(rows,week)
assert.deepEqual(t,countWeek(rows.toReversed(),week))
assert.equal(t.detail.length,16)
assert.equal(t.count,12)
for(const [reason,n] of Object.entries({重复:2,作废:1,测试:1}))
  assert.equal(t.detail.filter(r=>r.reason===reason).length,n)
console.table(t.detail.map(({row,event,task,at,reason})=>({row,event,task,utc:new Date(at).toISOString(),reason})))
console.log('COUNT PASS',t.count)
if(!args.length) {
  const card=selectModel()
  await withModel(card,async (readyMs,pid)=>{
    const {window,template}=await properties()
    const templateHash=createHash('sha256').update(template).digest('hex')
    const messages=weekMessages(t)
    const tokens=await measureChat(messages)
    const maxTokens=64
    assert.ok(tokens+maxTokens<=window,'证据超出窗口')
    const start=performance.now()
    const response=await complete(messages,{maxTokens})
    const ms=Math.round(performance.now()-start)
    const delivery=deliverWeek(t,response.content)
    assert.match(delivery.report,/本周首次完成12项。/)
    assert.ok(t.included.every(r=>delivery.report.includes(r.task+'/'+r.event)))
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    const record={t,peak,card,build,window,readyMs,templateHash,tokens,maxTokens,messages,response,ms,delivery}
    mkdirSync('.local',{recursive:true})
    writeFileSync('.local/week.json',JSON.stringify(record,null,2))
    console.log('原答',JSON.stringify(response.content),'核对',delivery.accepted,'就绪与生成 ms',readyMs,ms)
    console.log(delivery.report)
    console.log('WEEK PASS',t.count)
  })
}
