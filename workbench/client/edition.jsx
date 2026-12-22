import {useState} from 'react'

export function Edition({draft,busy,run,api,session,replaceDraft}) {
  const [record,setRecord]=useState(draft.frozen)
  const [note,setNote]=useState('依据本期事件、工单及所选资料整理。')
  const path='tasks/'+draft.taskId+'/v4'
  const freeze=()=>run('正在冻结',async()=>setRecord(await api(path,{note})))
  const download=()=>run('正在生成并核对文件',async()=>{
    const response=await fetch('/api/'+path+'/word',{headers:{Authorization:'Bearer '+session.token}})
    if(!response.ok) throw Error((await response.json()).message)
    const a=document.createElement('a')
    a.href=URL.createObjectURL(await response.blob())
    a.download='PAY-'+draft.draftId.slice(0,8)+'-v4.docx'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  })
  if(!record) return <section className="freeze">
    <h2>准备冻结 v4</h2>
    <p>冻结后正文和引文只读。下周计划会标注为建议。</p>
    <label>来源说明<input value={note} maxLength={100} disabled={!!busy}
      onChange={e=>setNote(e.target.value)}/></label>
    <button disabled={!!busy||!note.trim()} className="primary" onClick={freeze}>冻结五段私稿</button>
  </section>
  const {view,digest,allowed}=record
  return <>
    <Contents view={view} digest={digest} label="冻结版本">
      <div className="actions">{allowed?<button className="primary" onClick={download} disabled={!!busy}>导出 Word</button>:
        <small>当前身份可预览，无导出权限</small>}</div>
    </Contents>
    {session.user==='林'&&<Share {...{busy,run,api,path,digest,replaceDraft}}/>}
  </>
}

export function Contents({view,digest,label,children}) {
  return <section className="edition" aria-label={label}>
    <div className="row"><h2>{view.title}</h2><small>已冻结</small></div>
    <p>{view.byline}</p>
    {view.blocks.map(b=><div key={b.title} className="block">
      <h3>{b.title}</h3>{b.lines.map((text,i)=><p key={i}>{text}</p>)}</div>)}
    <h3>引文清单</h3>
    {view.references.map(text=><p key={text} className="ref">{text}</p>)}
    <p>内容摘要 {digest.slice(0,16)}</p>
    {children}
  </section>
}

function Share({busy,run,api,path,digest,replaceDraft}) {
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
    <h2>定向分享</h2>
    <p>只在本机教学收件箱交付，不发邮件。先检查六位成员的权限。</p>
    <button onClick={inspect} disabled={!!busy}>核对接收人</button>
    {plan&&<>
      <p>接收人　{plan.recipients.join('、')}</p>
      {plan.action==='stop'&&<p role="alert">缺少必需依据或没有共同资料，停止交付。</p>}
      {plan.action==='rebuild'&&<>
        <p>有 {plan.missing.length} 项依据未获全员授权。新稿不继承旧说明，请重新确认。</p>
        <button onClick={rebuild} disabled={!!busy}>用共同资料重建</button></>}
      {plan.action==='confirm'&&!plan.receipt&&<>
        <p>请核对五段内容和来源说明，确认不含额外的受限信息。</p>
        <button className="primary" onClick={confirm} disabled={!!busy}>确认向六人交付</button></>}
      {plan.receipt&&<p role="status">交付回执 · 链接仅限收件人打开　<a href={'#receive/'+plan.receipt}>{plan.receipt}</a></p>}
    </>}
  </section>
}
