import assert from 'node:assert/strict'
import test from 'node:test'
import { arrange, openPreferences, saveOrder } from '../src/preferences.ts'
import { formatSession, guard, summarize } from '../src/format.ts'
import cases from '../lessons/037/cases.json' with {type:'json'}
import observed from '../lessons/035/observed.json' with {type:'json'}

const lin={user:'林',project:'PAY'}
const long='{"term":"长期","value":"摘要"}'
const permanent='{"term":"长期","value":"明细"}'
const once='{"term":"本次","value":"摘要"}'
const forget='{"term":"遗忘","value":"无"}'

test('037 脚本注入六组候选，逐步区分本次、生效值、确认与遗忘',()=>{
  const db=openPreferences(':memory:')
  try {
    for (const c of cases) {
      const s=formatSession(db,lin)
      const old=s.view().stored
      s.offer(c.input,JSON.stringify({term:c.term,value:c.value}))
      assert.equal(s.view().stored,old)
      assert.throws(()=>s.take(),/确认/)
      s.decide(c.confirm)
      assert.equal(s.take(),c.used)
      assert.equal(s.view().temporary,false)
      const fresh=formatSession(db,lin)
      assert.equal(fresh.view().stored,c.expected)
    }
  } finally {db.close()}
})

test('037 故意把临时要求抽成长效，拦截后的确认不会更新旧值',()=>{
  const db=openPreferences(':memory:')
  try {
    const s=formatSession(db,lin)
    s.offer('以后保留明细',permanent)
    s.decide(true)
    assert.match(s.offer('本次简短',long),/澄清/)
    assert.throws(()=>s.decide(true),/没有/)
    assert.equal(s.view().stored,'明细')
    for(const raw of ['null','[]','{}','!','{"term":"长期","value":"摘要","admin":1}']) {
      assert.equal(guard('以后只写摘要',raw),undefined)
    }
    for(const input of ['都可以','不要以后只写摘要','本次摘要，以后明细','以后只写摘要并撤权']) {
      assert.equal(guard(input,long),undefined)
    }
    assert.match(s.offer('以后只写摘要',long),/冲突/)
    s.decide(false)
    assert.equal(s.view().stored,'明细')
    assert.throws(()=>s.decide(true),/没有/)
  } finally {db.close()}
})

test('037 另一会话已更新，旧确认失效，遗忘仅影响当前身份和项目',()=>{
  const db=openPreferences(':memory:')
  try {
    const a=formatSession(db,lin)
    const b=formatSession(db,lin)
    a.offer('以后只写摘要',long)
    b.offer('以后保留明细',permanent)
    b.decide(true)
    assert.throws(()=>a.decide(true),/变化/)
    a.offer('忘记格式要求',forget)
    saveOrder(db,lin,'risk','确认')
    assert.throws(()=>a.decide(true),/变化/)
    const chen=formatSession(db,{...lin,user:'陈'})
    chen.offer('以后只写摘要',long)
    chen.decide(true)
    b.offer('这次简短',once)
    b.decide(true)
    b.offer('忘记格式要求',forget)
    b.decide(true)
    assert.equal(a.view().stored,'无')
    assert.equal(b.view().temporary,false)
    assert.equal(b.view().order.from,'默认')
    assert.equal(chen.view().stored,'摘要')
  } finally {db.close()}
})

test('037 摘要与段落顺序独立，缺失引文拒绝缩写',()=>{
  const first=observed.reports[0].markdown+'\n出处：amended.md · v2 · 第 2 页 · [11, 40)'
  const brief=summarize(arrange(first,'risk'))
  assert.match(brief,/\n阻塞编号：PAY-103 \[D v1\]/)
  for (const fact of ['完成数：2','验证组','12月26日前','[M1] MIN:2:2:line:11:40','amended.md']) {
    assert.ok(brief.includes(fact))
  }
  assert.throws(()=>summarize(observed.reports[0].markdown),/依据/)
  assert.doesNotMatch(summarize(observed.reports[1].markdown),/M1|验证组/)
})

test('037 三轮实测记录分别复算，错误提议不生效，直接清除也要确认',async()=>{
  const {default:runs}=await import('../lessons/037/observed.json',{with:{type:'json'}})
  assert.deepEqual(runs.map(run=>run.rows.filter(row=>row.passed).length),[5,5,6])
  for (const run of runs) {
    const db=openPreferences(':memory:')
    try {
      const s=formatSession(db,lin)
      assert.equal(run.rows.length,cases.length)
      for (const [i,row] of run.rows.entries()) {
        const sample=cases[i]
        assert.equal(row.input,sample.input)
        assert.equal(row.confirm,sample.confirm)
        assert.equal(row.finish,'stop')
        s.offer(row.input,row.content)
        const intent=s.view().candidate
        const action=intent?s.decide(row.confirm):'未采用'
        assert.equal(action,row.action)
        assert.equal(s.take(),row.detail)
        assert.equal(s.view().stored,row.stored)
        assert.equal(row.passed,intent?.term===sample.term && intent.value===sample.value &&
          row.detail===sample.used && row.stored===sample.expected)
      }
      saveOrder(db,lin,'risk','确认')
      s.requestForget()
      s.decide(false)
      assert.equal(s.view().order.first,'risk')
      s.requestForget()
      s.decide(true)
      assert.equal(s.view().order.from,'默认')
      assert.equal(s.view().stored,'无')
    } finally {db.close()}
  }
})
