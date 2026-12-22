import { openTeam } from '../src/team.ts'
import { localSite } from './local-site.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { withModel } from '../scripts/session.ts'
import { selectModel,build } from '../scripts/local.ts'
import { peakBytes } from '../scripts/peak.ts'
import { properties } from '../src/tokenizer.ts'
import { recipients } from '../src/sharing.ts'

const {database,errors,blocked,guard,instance,client}=await localSite('resumed')
const card=selectModel()
try {
  await withModel(card,async(readyMs,pid)=>{
    const {window,template}=await properties()
    const templateHash=createHash('sha256').update(template).digest('hex')
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      let id,old,supply,revoked,approval,decision
      const link=(client,name)=>client.page.getByRole('link',{name,exact:true}).click()
      const sequence=[]
      const reason='核对测试组交付约定'
      const first=await instance('return',async origin=>{
        const writer=await client(browser,origin,'林')
        const reviewer=await client(browser,origin,'陈')
        try {
          await writer.page.getByRole('checkbox',{name:'retention.md'}).check()
          await writer.button(/生成周报私稿/).click()
          await writer.button('冻结五段私稿').click()
          await link(writer,'审核流程')
          await writer.page.getByText('尚未提交 · v4').waitFor()
          id=new URL(writer.page.url()).hash.slice(6)
          const path='flows/'+id
          const opening=await writer.api(path)
          old={version:4,digest:opening.digest,id:'old-approve',action:'approve',confirm:true,recipients}
          await writer.button('提交给陈复核').click()
          await writer.page.getByText('待复核 · v4').waitFor()
          await link(reviewer,'待办')
          await link(reviewer,'审核待办')
          await reviewer.page.getByRole('link',{name:/v4 · 待复核/}).click()
          await reviewer.page.getByLabel('退回原因').fill(reason)
          await reviewer.button('退回补证').click()
          await reviewer.page.getByText('已退回 · v4').waitFor()
          await link(writer,'审核待办')
          await writer.page.getByText(new RegExp(reason)).waitFor()
          await writer.page.getByText(/待补证据.*MIN/).waitFor()
          await writer.page.getByRole('link',{name:/v4 · 已退回/}).click()
          const sent=writer.page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith(path))
          await writer.button('补入纪要并重审').click()
          supply=(await sent).postDataJSON()
          await writer.page.getByText('待复审 · v5').waitFor()
          await writer.page.getByText(/测试组须在12月22日前/).waitFor()
          // 第二份任务尚未批准，留作失权恢复的反例。
          const spare=await writer.post('tasks',{project:'PAY',documents:['KEEP']},201,'spare')
          const {digest}=await writer.post('tasks/'+spare.id+'/v4',{note:'根据本期事件、工单及所选资料整理。'})
          await writer.post('flows/'+spare.id,{id:'send',action:'submit',version:4,digest})
          revoked={task:spare.id,input:{...old,digest}}
        } finally {await writer.page.close();await reviewer.page.close()}
      })
      const second=await instance('resume',async origin=>{
        const writer=await client(browser,origin,'林')
        const reviewer=await client(browser,origin,'陈','#flows')
        try {
          const path='flows/'+id
          const retry=await writer.post(path,supply)
          assert.equal(retry.current.version,5)
          await reviewer.post(path,old,409)
          await reviewer.page.getByRole('link',{name:/v5 · 待复审/}).click()
          await reviewer.page.getByText(new RegExp(reason)).waitFor()
          await reviewer.page.getByText(/延期原因未核实/).waitFor()
          const sent=reviewer.page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith(path))
          await reviewer.button('同意本版及六人名单').click()
          decision=(await sent).postDataJSON()
          await reviewer.page.getByText('已通过 · v5').waitFor()
          const once=await reviewer.post(path,decision)
          const twice=await reviewer.post(path,decision)
          assert.deepEqual(once,twice)
          approval=once.result.approval
          assert.ok(approval)
          assert.equal((await writer.api(path)).approval,approval)
          await reviewer.page.getByRole('region',{name:'审核状态'}).screenshot({path:'.local/approved.png'})
        } finally {await writer.page.close();await reviewer.page.close()}
      })
      const db=openTeam(database)
      try {
        const events=db.prepare('SELECT result FROM review_event WHERE task=? ORDER BY rowid').all(id)
        sequence.push(...events.map(r=>JSON.parse(r.result).stage))
        assert.deepEqual(sequence,['pending','returned','resubmitted','approved'])
        assert.equal(db.prepare('SELECT count(*) n FROM editions WHERE task=?').get(id).n,2)
        assert.equal(db.prepare('SELECT count(*) n FROM approvals').get().n,1)
        assert.equal(db.prepare('SELECT id FROM approvals WHERE task=? AND version=5').get(id).id,approval)
        assert.equal(db.prepare("UPDATE reviewers SET active=0,revision=revision+1 WHERE user='陈'").run().changes,1)
      } finally {db.close()}
      const third=await instance('denied',async origin=>{
        const reviewer=await client(browser,origin,'陈')
        const writer=await client(browser,origin,'林')
        try {
          await reviewer.post('flows/'+id,decision,403)
          await reviewer.post('flows/'+revoked.task,revoked.input,403)
          assert.deepEqual(await reviewer.api('flows'),[])
          const current=await writer.api('flows/'+id)
          await writer.post('threads/'+id+'/5/deliver',{confirm:true,digest:current.digest,recipients},403)
        } finally {await writer.page.close();await reviewer.page.close()}
      })
      const audit=openTeam(database)
      try {
        assert.equal(audit.prepare('SELECT count(*) n FROM approvals').get().n,1)
        assert.equal(audit.prepare('SELECT count(*) n FROM deliveries').get().n,0)
      } finally {audit.close()}
      assert.equal(first.calls.length,4)
      assert.equal(second.calls.length+third.calls.length,0)
      assert.deepEqual(errors,[])
      assert.deepEqual(blocked,['probe','probe','probe'])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const data={card,build,window,templateHash,readyMs,peak,edge:browser.version(),sequence,approval,
        processes:[first.pid,second.pid,third.pid],calls:first.calls}
      writeFileSync('.local/resume.json',JSON.stringify(data,null,2))
      console.log('RESUME PASS',sequence.join(','),data.processes.length,first.calls.length)
    } finally {await browser.close()}
  })
} finally {guard.close()}
