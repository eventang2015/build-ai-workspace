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

const {database,errors,blocked,guard,instance,client}=await localSite('compared','./standalone.mjs')
const card=selectModel()
try {
  await withModel(card,async(readyMs,pid)=>{
    const {window,template}=await properties()
    const templateHash=createHash('sha256').update(template).digest('hex')
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      let id,firstPlan,secondPlan,finished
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
          const check=async expected=>{
            const {study}=await writer.api(path+'/study')
            sequence.push(study?.queries??0)
            assert.equal(sequence.at(-1),expected)
            return study
          }
          assert.equal(await check(0),null)
          const {digest}=await writer.api(path)
          await writer.post(path+'/plan',{version:4,digest,tokens:769,queries:2},400)
          assert.equal(await check(0),null)
          async function propose(button) {
            const response=writer.page.waitForResponse(r=>r.url().endsWith(path+'/plan'))
            await writer.button(button).click()
            const reply=await response
            assert.equal(reply.status(),201,await reply.text())
          }
          await propose('查看或生成调查计划')
          const area=writer.page.getByRole('region',{name:'延期调查'})
          await area.getByText(/已查询 0 次/).waitFor()
          firstPlan=await check(0)
          assert.equal(firstPlan.steps[0].tool,'ticket')
          const old={id:firstPlan.steps[0].id,confirm:true}
          await writer.post(path+'/query',{...old,confirm:false},400)
          await check(0)
          await writer.button('仅批准查工单').click()
          await area.getByText(/已查询 1 次/).waitFor()
          await area.getByText(/延期原因未核实/).waitFor()
          await check(1)
          await propose('申请补查计划')
          await writer.button('批准查纪要、核数并提交复审').waitFor()
          secondPlan=await check(1)
          assert.equal(secondPlan.steps[1].tool,'minutes')
          await writer.post(path+'/query',old,400)
          await check(1)
          await area.screenshot({path:'.local/plan.png'})
        } finally {await writer.page.close();await reviewer.page.close()}
      })
      const second=await instance('finish',async origin=>{
        const writer=await client(browser,origin,'林','#flow/'+id)
        const reviewer=await client(browser,origin,'陈','#flow/'+id)
        try {
          await writer.button('查看或生成调查计划').click()
          const response=writer.page.waitForResponse(r=>r.url().endsWith('/query'))
          await writer.button('批准查纪要、核数并提交复审').click()
          finished=await (await response).json()
          assert.equal(finished.phase,'submitted')
          sequence.push(finished.queries)
          assert.equal(finished.steps[1].id,secondPlan.steps[1].id)
          assert.deepEqual(finished.steps.map(s=>s.read.ref.id),['D','MIN'])
          await writer.page.getByText('待复审 · v5').waitFor()
          await reviewer.button('刷新状态').click()
          await reviewer.page.getByText('待复审 · v5').waitFor()
          await reviewer.page.getByText(/测试组须在12月22日前/).waitFor()
          await reviewer.page.getByRole('region',{name:'审核原稿'}).getByText(/延期原因未核实/).waitFor()
          const panel=reviewer.page.getByRole('region',{name:'调查核对回执'})
          await panel.getByText(/首次完成 12 项.*测试组.*延期原因未核实/).waitFor()
          await panel.getByText(/NOW v1.*D v1.*MIN v1.*T17-E1 v1/).waitFor()
          await panel.screenshot({path:'.local/compared.png'})
          await reviewer.button('同意本版及六人名单').click()
          await reviewer.page.getByText('已通过 · v5').waitFor()
        } finally {await writer.page.close();await reviewer.page.close()}
      })
      const db=openTeam(database)
      try {
        assert.equal(db.prepare('SELECT count(*) n FROM approvals WHERE version=5').get().n,1)
        assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,0)
        assert.equal(db.prepare('SELECT count(*) n FROM editions').get().n,2)
        const {receipt,...study}=finished
        assert.deepEqual(JSON.parse(db.prepare('SELECT body FROM studies WHERE task=?').get(id).body),study)
        assert.deepEqual(JSON.parse(db.prepare("SELECT response FROM risk_reports WHERE state='submitted' AND task=?").get(id).response),receipt)
        assert.equal(receipt.route,'single')
        assert.equal(receipt.requests,3)
      } finally {db.close()}
      assert.equal(first.calls.length,4)
      assert.equal(second.calls.length,3)
      assert.deepEqual(sequence,[0,0,0,0,1,1,1,2])
      assert.deepEqual(errors,[])
      assert.deepEqual(blocked,['probe','probe'])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const data={card,build,window,templateHash,readyMs,peak,edge:browser.version(),sequence,finished,
        processes:[first.pid,second.pid],calls:first.calls.concat(second.calls)}
      writeFileSync('.local/compared.json',JSON.stringify(data,null,2))
      console.log('COMPARED PASS',sequence.join(','),finished.spent,finished.receipt.tokens,data.calls.length)
    } finally {await browser.close()}
  })
} finally {guard.close()}
