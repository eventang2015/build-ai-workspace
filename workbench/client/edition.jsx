import {Comparison,Recall} from './comparison.jsx'
import { Publication } from './publication.jsx'
import {useState} from 'react'

function download(run,session,path,name) {
  return run('正在生成并核对文件',async()=>{
    const response=await fetch('/api/'+path+'/word',{headers:{Authorization:'Bearer '+session.token,'X-Download-Id':crypto.randomUUID()}})
    if(!response.ok) throw Error((await response.json()).message)
    const a=document.createElement('a')
    a.href=URL.createObjectURL(await response.blob())
    a.download=name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
}

export function Edition({draft,busy,run,api,session,replaceDraft}) {
  const [record,setRecord]=useState(draft.frozen)
  const [note,setNote]=useState('依据本期事件、工单及所选资料整理。')
  const [risk,riskText]=useState('')
  const [plan,planText]=useState('')
  const path='tasks/'+draft.taskId+'/v4'
  const freeze=()=>run('正在冻结',async()=>setRecord(await api(path,{note,...(risk?{risk}:{}),...(plan?{plan}:{})})))
  if(!record) return <section className="freeze">
    <h2>准备冻结 v4</h2>
    <p>冻结后正文和引文只读。下周计划会标注为建议。</p>
    <label>来源说明<input value={note} maxLength={100} disabled={!!busy}
      onChange={e=>setNote(e.target.value)}/></label>
    <details><summary>冻结前添加人工意见</summary>
      <label>风险补充<input value={risk} maxLength={80} onChange={e=>riskText(e.target.value)}/></label>
      <label>计划补充<input value={plan} maxLength={80} onChange={e=>planText(e.target.value)}/></label>
    </details>
    <button disabled={!!busy||!note.trim()} className="primary" onClick={freeze}>冻结五段私稿</button>
  </section>
  const {view,digest,allowed}=record
  return <>
    <Contents view={view} digest={digest} label="冻结版本">
      <div className="actions">
        {session.user==='林'&&<a href={'#flow/'+draft.taskId}>审核流程</a>}
        <a href={'#thread/'+draft.taskId+'/4'}>评论与转交 v4</a>
        {allowed?<button className="primary" onClick={()=>download(run,session,path,'PAY-'+draft.draftId.slice(0,8)+'-v4.docx')} disabled={!!busy}>导出 Word</button>:
        <small>当前身份可预览，无导出权限</small>}</div>
    </Contents>
    <Wording {...{busy,run,api,record,session,replaceDraft}}/>
  </>
}

export function Contents({view,digest,label,children,riskAction}) {
  return <section className="edition" aria-label={label}>
    <div className="row"><h2>{view.title}</h2><small>已冻结</small></div>
    <p>{view.byline}</p>
    {view.blocks.map(b=><div key={b.title} className="block">
      <h3>{b.title}</h3>{b.lines.map((text,i)=><p key={i}>{text}</p>)}
      {b.title==='风险'&&riskAction}</div>)}
    <h3>引文清单</h3>
    {view.references.map(text=><p key={text} className="ref">{text}</p>)}
    <p>内容摘要 {digest.slice(0,16)}</p>
    {children}
  </section>
}

function Share({busy,run,api,path,digest,replaceDraft,version,paired}) {
  const [plan,review]=useState()
  const inspect=()=>run('核对权限',async()=>review(await api(path+'/audience')))
  const rebuild=()=>run('按共同权限重建',async()=>{
    const next=await api(path+'/rebuild',{})
    await replaceDraft(next.item.task)
  })
  const confirm=()=>run('核对并交付',async()=>{
    const r=await api(path+'/deliver',{confirm:true,digest,recipients:plan.recipients})
    review({...plan,receipt:r.id})
  })
  return <section className="share">
    <h2>定向分享 · v{version}</h2>
    <p>只在本机教学收件箱交付，不发邮件。先检查六位成员的权限。</p>
    <button onClick={inspect} disabled={!!busy}>核对接收人</button>
    {plan&&<>
      <p>接收人　{plan.recipients.join('、')}</p>
      {plan.action==='stop'&&<p role="alert">缺少必需依据、没有共同资料或版本已过期，停止交付。</p>}
      {plan.action==='rebuild'&&<>
        <p>有 {plan.missing.length} 项依据未获全员授权。新稿不继承旧说明，请重新确认。</p>
        <button onClick={rebuild} disabled={!!busy}>用共同资料重建</button></>}
      {plan.action==='confirm'&&!plan.receipt&&!plan.approval&&<p role="status">
        等待复核。请先从本版评论转交给陈，复核后再点“核对接收人”。</p>}
      {plan.action==='confirm'&&!plan.receipt&&plan.approval&&<>
        <p>请核对五段内容和来源说明，确认不含额外的受限信息。</p>
        <button className="primary" onClick={confirm} disabled={!!busy}>确认向六人交付</button></>}
      {plan.receipt&&<p role="status">交付回执 · 查看当前权限　<a href={'#receive/'+plan.receipt}>{plan.receipt}</a></p>}
      {paired&&plan.receipt&&<Recall key={plan.receipt} {...{api,run,busy,plan,review,digest}}/>}
      {document.documentElement.dataset.tenant&&plan.receipt&&version===4&&
        <Publication key={plan.receipt} {...{api,busy,run,digest}} delivery={plan.receipt}/>}
    </>}
  </section>
}

function Wording({busy,run,api,record,session,replaceDraft}) {
  const [current,store]=useState(record)
  const [proposal,show]=useState()
  const path='tasks/'+current.item.task
  const author=document.documentElement.dataset.tenant&&session.user==='林'
  const paired=author&&current.item.version===5&&current.item.snapshot==='C52'
  const latest=()=>run('读取新版本',async()=>{
    show(null)
    store(await api(path+'/latest'))
  })
  const suggest=()=>run('改写说明',async()=>{
    show(null)
    show(await api(path+'/wording',{block:'sources',digest:current.digest}))
  })
  const accept=()=>run('保存新版本',async()=>{
    store(await api(path+'/accept',{id:proposal.id,confirm:true}))
    show(null)
  })
  return <>
    <section className="wording">
      <h2>局部修订 · 基于 v{current.item.version}</h2>
      <p>只改来源说明。请核对是否保留原意，新版本需要重新转交和复核。</p>
      <div className="actions">
        <button disabled={!!busy} onClick={latest}>读取最新版本</button>
        <button disabled={!!busy} onClick={suggest}>润色来源说明</button>
      </div>
      {proposal&&<>
        <h3>原文</h3><p>{proposal.prior}</p>
        <h3>建议</h3><p>{proposal.suggested}</p>
        <div className="actions">
          <button disabled={!!busy} onClick={()=>show(null)}>保留原文</button>
          <button disabled={!!busy} className="primary" onClick={accept}>确认另存为 v{current.item.version+1}</button>
        </div>
      </>}
    </section>
    {author&&current.item.version===4&&current.item.snapshot==='C51'&&
      current.item.sections.some(s=>s.facts.some(f=>f.ref.id==='MIN'))&&
      <Comparison {...{api,path,busy,run}} base={current.digest} save={value=>{show(null);store(value)}}/>}
    {current.item.version>4&&<Contents {...current} label="修订后私稿">
      <a href={'#thread/'+current.item.task+'/'+current.item.version}>评论与转交 v{current.item.version}</a>
      {paired&&current.allowed&&<div className="actions"><button className="primary" disabled={!!busy}
        onClick={()=>download(run,session,'threads/'+current.item.task+'/5','PAY-v5.docx')}>导出 v5 Word</button></div>}
    </Contents>}
    {session.user==='林'&&<Share key={current.digest} {...{paired,busy,run,api,replaceDraft}}
      path={current.item.version===4?path+'/v4':'threads/'+current.item.task+'/'+current.item.version}
      digest={current.digest} version={current.item.version}/>}
  </>
}
