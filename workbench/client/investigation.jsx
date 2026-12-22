import {useState} from 'react'

export function Investigation({record,path,reload,session,request}) {
  const [study,show]=useState()
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const api=(part,body)=>request(session,path+'/'+part,body)
  async function run(action) {
    wait(true)
    fail('')
    try {
      const next=await action()
      show(next)
      if(next.phase==='submitted') await reload()
    } catch(e) {
      fail(e.message)
      show(undefined)
    } finally {wait(false)}
  }
  const plan=()=>api('plan',{version:record.version,digest:record.digest,tokens:768,queries:2})
  async function start() {
    const {study}=await api('study')
    return study??plan()
  }
  const step=study?.steps.at(-1)
  return <section aria-label="延期调查">
    <h3>调查联调延期</h3>
    <p>最多查两次，共用 768 个规划 token。每一步需要你单独授权。</p>
    {!study&&<button disabled={busy} onClick={()=>run(start)}>查看或生成调查计划</button>}
    {busy&&<p role="status">正在核对调查进度…</p>}
    {error&&<p role="alert">{error}</p>}
    {study&&<>
      <p>已查询 {study.queries} 次 · 规划消耗 {study.spent} token</p>
      {study.steps.map(s=><div key={s.id} className="comment">
        <strong>{s.question}</strong>
        <p>{s.tool} · {s.source} v1 · 拟查一次 · 规划输入 {s.input}，输出预留 {s.reserve}，实用 {s.output}</p>
        {s.read&&<p>{s.read.text} [{s.source} v1 · {s.read.ref.locator}]</p>}
      </div>)}
      {study.queries>0&&<p>延期原因未核实。单凭交样约定也不能认定责任。</p>}
      {study.phase==='partial'&&<>
        <p>工单没有交样人和日期。扩大资料范围需要再次批准。</p>
        <button disabled={busy} onClick={()=>run(plan)}>申请补查计划</button>
      </>}
      {study.phase==='proposed'&&<button className="primary" disabled={busy}
        onClick={()=>run(()=>api('query',{id:step.id,confirm:true}))}>
        {step.tool==='ticket'?'仅批准查工单':'批准查纪要、补入私稿并提交复审'}</button>}
      {study.phase==='stopped'&&<p>调查已停止，请人工核对。不会自动重发。</p>}
      {study.phase==='planning'&&<button disabled={busy}
        onClick={()=>run(start)}>计划处理中，重新读取</button>}
    </>}
  </section>
}
