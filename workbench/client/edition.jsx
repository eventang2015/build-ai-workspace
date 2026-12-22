import {useState} from 'react'

export function Edition({draft,busy,run,api,session}) {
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
  return <section className="edition" aria-label="冻结版本">
    <div className="row"><h2>{view.title}</h2><small>已冻结</small></div>
    <p>{view.byline}</p>
    {view.blocks.map(b=><div key={b.title} className="block">
      <h3>{b.title}</h3>{b.lines.map((text,i)=><p key={i}>{text}</p>)}</div>)}
    <h3>引文清单</h3>
    {view.references.map(text=><p key={text} className="ref">{text}</p>)}
    <p>内容摘要 {digest.slice(0,16)}</p>
    <div className="actions">{allowed?<button className="primary" onClick={download} disabled={!!busy}>导出 Word</button>:
      <small>当前身份可预览，无导出权限</small>}</div>
  </section>
}
