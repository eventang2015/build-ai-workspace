import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { withModel } from '../../scripts/session.ts'
import { selectModel, build } from '../../scripts/local.ts'
import { peakBytes } from '../../scripts/peak.ts'
import { properties, measureChat } from '../../src/tokenizer.ts'
import { complete } from '../../src/model.ts'
import { brief, collect, coverageText } from '../../src/coverage.ts'
import { author } from '../044/sample.ts'
import { scene } from './sample.ts'

const args=process.argv.slice(2)
if(args.length && args.join(' ')!=='--list') throw Error('仅支持 --list')
const db=scene()
try {
  const pack=await collect(db,author)
  console.log(coverageText(pack))
  assert.equal(pack.total,5)
  assert.equal(pack.ratio,0.6)
  assert.deepEqual(pack.missing.map(r=>r.status),['失败','待处理'])
  assert.doesNotMatch(JSON.stringify(pack),/restricted-ledger|QZ491|HIDDEN/)
  console.log('COVERAGE PASS 3/5')
  if(!args.length) {
    const card=selectModel()
    await withModel(card,async (readyMs,pid)=>{
      const {window,template}=await properties()
      const templateHash=createHash('sha256').update(template).digest('hex')
      const result=await brief(db,author,async messages=>{
        assert.ok(await measureChat(messages)+64<=window)
        return complete(messages,{maxTokens:64})
      })
      const {answer,report}=result
      const questionTokens=await measureChat(answer.messages)
      assert.match(answer.markdown,/测试组 · 期限：12月22日前 \[M1\]/)
      assert.match(report,/本周首次完成12项。/)
      assert.match(report,/延期原因未核实/)
      assert.match(report,/3\/5（60%）/)
      assert.match(report,/失败 checklist.md/)
      assert.match(report,/待处理 scan.pdf/)
      assert.doesNotMatch(JSON.stringify(result),/restricted-ledger|QZ491|HIDDEN/)
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      mkdirSync('.local',{recursive:true})
      writeFileSync('.local/coverage.json',JSON.stringify({card,build,readyMs,peak,window,questionTokens,templateHash,result},null,2))
      console.log(result.question,result.top,answer.markdown)
      console.log('问答原答',answer.raw,'不符',answer.errors)
      console.log('统计原答',result.response.content,'核对',result.accepted)
      console.log(report)
      console.log('BRIEF PASS 12 3/5')
    })
  }
} finally { db.close() }
