import {Followup} from './followup.jsx'
import {Investigation} from './investigation.jsx'
import {useEffect,useRef,useState} from 'react'
import {Contents} from './edition.jsx'

const label={generated:'尚未提交',pending:'待复核',returned:'已退回',resubmitted:'待复审',
  approved:'已通过',cancelled:'已取消'}

export function Flow({request,session,link}) {
  const list=link==='#flows'
  const id=list?'':link.slice(6)
  const path=list?'flows':'flows/'+id
  const [record,set]=useState()
  const [reason,write]=useState('')
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const last=useRef()
  async function run(action) {
    wait(true)
    fail('')
    try {set(await action())}
    catch(e){if(e.status===401||e.status===403) set(undefined)
      fail(e.message)}
    finally{wait(false)}
  }
  const reload=()=>run(async()=>{
    if(!list&&!/^[a-f0-9-]{36}$/.test(id)) throw Error('无效任务号')
    return request(session,path)
  })
  useEffect(()=>{reload()},[])
  const act=(action,extra={})=>run(async()=>{
    const body={action,version:record.version,digest:record.digest,...extra}
    const key=JSON.stringify(body)
    if(last.current?.key!==key) last.current={key,id:crypto.randomUUID()}
    const response=await request(session,path,{...body,id:last.current.id})
    return response.current
  })
  const review=['pending','resubmitted'].includes(record?.stage)
  const terminal=['approved','cancelled'].includes(record?.stage)
  return <main className="shell inbox">
    <div className="intro"><h1>{list?'审核待办':'审核流程'}</h1>
      <div className="actions"><a href="#">返回工作台</a>{!list&&session.user!=='林'&&<a href="#flows">审核待办</a>}
        <button disabled={busy} onClick={reload}>刷新状态</button></div></div>
    {error&&<p role="alert">{error}</p>}
    {record&&(list?<section>
      <h2>我参与的审核</h2>
      {record.length===0&&<p>暂无审核记录</p>}
      {record.map(r=><div className="comment" key={r.task}>
        <a href={'#flow/'+r.task}>PAY 周报 v{r.version} · {label[r.stage]} · {r.task.slice(0,8)}</a>
        {r.reason&&<p>最近退回原因　{r.reason}</p>}
        {r.required&&<p>待补证据　{r.required}</p>}
      </div>)}
    </section>:<>
      <section aria-label="审核状态">
        <h2>{label[record.stage]} · v{record.version}</h2>
        {record.reason&&<p>最近退回原因　{record.reason}</p>}
        {record.required&&<p>待补证据　{record.required}</p>}
        {record.approval&&<p>复核回执　{record.approval}</p>}
        {record.comment&&<p><a href={'#comment/'+record.comment}>查看本次批注</a></p>}
      </section>
      {document.documentElement.dataset.tenant&&record.stage==='approved'&&
        <Followup key={record.approval} {...{path,session,request,record}}/>}
      {record.receipt&&<section aria-label="调查核对回执">
        <h2>单 Agent 核对 · v{record.version}</h2>
        <p>首次完成 {record.receipt.draft.count} 项 · 交样方 {record.receipt.draft.owner} · 延期原因{record.receipt.draft.reason}</p>
        <p>依据　{record.receipt.report.sources.map(r=>r.id+' v'+r.version).join('、')}</p>
        <p>核对请求 {record.receipt.requests} 次 · {record.receipt.tokens} token</p>
      </section>}
      <Contents {...record} label="审核原稿" riskAction={
        record.owner&&record.stage==='returned'&&record.version===4&&
        <Investigation {...{record,path,reload,session,request}}/>}/>
      <section className="discussion">
        <h2>本次处理</h2>
        {record.owner&&record.stage==='generated'&&<>
          <p>提交后转交陈，启用审核流程。此任务仅可在这里补证，不能再直接改稿。</p>
          <button className="primary" disabled={busy} onClick={()=>act('submit')}>提交给陈复核</button>
        </>}
        {record.owner&&record.stage==='returned'&&<button className="primary" disabled={busy}
          onClick={()=>act('supply',{document:'MIN'})}>补入纪要并重审</button>}
        {record.owner&&review&&<p>等待陈核对这份版本。</p>}
        {!record.owner&&review&&<>
          <p>请核对原稿及接收人　{record.recipients.join('、')}</p>
          <button className="primary" disabled={busy||!!reason.trim()}
            onClick={()=>act('approve',{confirm:true,recipients:record.recipients})}>同意本版及六人名单</button>
          <label>退回原因<textarea value={reason} maxLength={200} onChange={e=>write(e.target.value)}/></label>
          <button disabled={busy||!reason.trim()} onClick={()=>act('return',{reason:reason.trim()})}>退回补证</button>
        </>}
        {!record.owner&&record.stage==='returned'&&<p>等待作者补齐材料。</p>}
        {record.owner&&!terminal&&record.stage!=='generated'&&
          <button disabled={busy} onClick={()=>act('cancel')}>取消本次审核</button>}
        {terminal&&<p>{record.approval?'已登记批准。作者仍需回到工作台，读取最新版本并核对接收人。':'本次审核已关闭。'}</p>}
      </section>
    </>)}
  </main>
}
