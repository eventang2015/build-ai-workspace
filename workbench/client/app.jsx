import { Timeline } from './timeline.jsx'
import {Friday} from './friday.jsx'
import {Document} from './document.jsx'
import {Flow} from './flow.jsx'
import {useState,useEffect,useRef} from 'react'
import {Review} from './review.jsx'
import {Inbox} from './inbox.jsx'
import {Edition} from './edition.jsx'
import {subscribe} from './stream.mjs'
import {createRoot} from 'react-dom/client'

const tenant=document.documentElement.dataset.tenant

async function request(session,path,body,key) {
  const response=await fetch('/api/'+path,{
    method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),
      ...(session?{Authorization:'Bearer '+session.token}:{}),...(key?{'Idempotency-Key':key}:{})},
    body:body?JSON.stringify(body):undefined
  })
  const result=await response.json()
  if(response.status===401&&tenant&&session)
    window.dispatchEvent(new CustomEvent('pay-session-ended',{detail:session.token}))
  if(!response.ok) throw Object.assign(Error(result.message??'请求失败'),{status:response.status})
  return result
}

const brand=<strong className="brand"><span className="mark" aria-hidden="true"><i/><i/><i/></span> PAY <span>项目助手</span></strong>

function App() {
  const [session,setSession]=useState(()=>JSON.parse(sessionStorage.getItem('pay')||'null'))
  const [link,setLink]=useState(location.hash)
  useEffect(()=>{
    const update=()=>setLink(location.hash)
    window.addEventListener('hashchange',update)
    return ()=>window.removeEventListener('hashchange',update)
  },[])
  const [project,setProject]=useState(session?.projects[0])
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  useEffect(()=>{
    const expired=event=>{
      if(session&&event.detail===session.token) {
        sessionStorage.removeItem('pay')
        setSession(null)
        setProject(null)
        fail('会话已失效，请重新登录')
      }
    }
    window.addEventListener('pay-session-ended',expired)
    return ()=>window.removeEventListener('pay-session-ended',expired)
  },[session])
  async function change(handle,password) {
    wait(true)
    fail('')
    try {
      if(session) {
        try { await request(session,'logout',{}) }
        finally { sessionStorage.removeItem('pay');setSession(null);setProject(null) }
      } else {
        const next=await request(null,'login',tenant?{handle,password}:{handle})
        sessionStorage.setItem('pay',JSON.stringify(next))
        setSession(next)
        setProject(next.projects[0])
      }
    } catch(e) {fail(e.message)} finally {wait(false)}
  }
  if(!session&&tenant) return <main className="login">
    {brand}
    <h1>{tenant} · 周报工作台</h1>
    <p>使用本次启动分配的本地账号与临时口令。切换企业请打开相应的本机地址。</p>
    <form className="identity" onSubmit={e=>{
      e.preventDefault()
      const form=e.currentTarget
      const data=new FormData(form)
      form.elements.namedItem('password').value=''
      change(String(data.get('handle')),String(data.get('password')))
    }}>
      <label>本地账号<input name="handle" maxLength={40} autoComplete="username" required/></label>
      <label>临时口令<input name="password" type="password" autoComplete="current-password" maxLength={128} required/></label>
      {error&&<p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy?'正在核对…':'登录工作台'}</button>
    </form>
  </main>
  if(!session) return <main className="login">
    {brand}<h1>周报工作台</h1><p>仅使用随课虚构资料。选择教学身份进入本机项目。</p>
    <div className="roles">{[['author','林','作者'],['member','陈','同组成员'],['guest','访客','无项目权限']].map(([id,name,role])=>
      <button key={id} disabled={busy} onClick={()=>change(id)}><b>{name}</b><span>{role}</span><span aria-hidden="true">→</span></button>)}</div>
    <details><summary>其他接收人</summary><div className="roles">
      {['周','吴','许','何','赵'].map((name,i)=><button key={name} disabled={busy}
        onClick={()=>change('reader'+(i+1))}>{name} · 接收人</button>)}
    </div></details>
    {error&&<p role="alert">{error}</p>}</main>
  return <>
    <header><div className="shell bar">{brand}
      <div className="access"><span className="local">{tenant||'本机运行'}</span>
        {session.user==='林'&&<a href="#flows">审核待办</a>}
        {session.user==='陈'&&<a href="#reviews">待办</a>}
        {session.user==='陈'&&!link.startsWith('#receive/')&&<a href="#receive/">收件箱</a>}
        <b>{session.user}</b><button className="link" disabled={busy} onClick={()=>change()}>退出</button>
      </div></div></header>
    {tenant&&link.startsWith('#document/')?<Document key={link} {...{link,session,request}}/>:
      /^#(flows$|flow\/)/.test(link)?
      <Flow key={session.user+link} {...{link,request,session}}/>:
      /^#(reviews$|comment\/|thread\/)/.test(link)?
      <Review key={session.user+link} {...{link,request,session}}/>:
      tenant&&link.startsWith('#published/')?
      <Inbox key={session.user+link} id={link.slice(11)} published session={session} request={request}/>:
      link.startsWith('#receive/')||!['陈','林','访客'].includes(session.user)?
      <Inbox key={session.user+link} id={link.slice(9)} session={session} request={request}/>:
      project?<Project key={project} {...{project,session,setProject}}/>:
      <main className="shell"><h1>暂无可访问项目</h1><p>请退出后选择获准成员。</p></main>}
  </>
}

function Project({project,session,setProject}) {
  const [view,save]=useState()
  const [picks,choose]=useState([])
  const [draft,show]=useState()
  const [pending,wait]=useState('')
  const [active,start]=useState('')
  const [steps,update]=useState([])
  const [paused,pause]=useState(false)
  const connection=useRef(null)
  const busy=pending||active
  useEffect(()=>()=>connection.current?.abort(),[])
  const [notice,note]=useState('')
  const [error,fail]=useState('')
  const [source,open]=useState()
  const [choice,propose]=useState()
  const preview=useRef(null)
  useEffect(()=>{if(draft && window.innerWidth<900) preview.current?.focus()},[draft])
  const dialog=useRef(null)
  const input=useRef(null)
  const [grant,allow]=useState(false)
  const recipients=['陈','周','吴','许','何','赵']
  const path='projects/'+project
  const api=(...args)=>request(session,...args)
  async function refresh() {save(await api(path))}
  async function run(label,operation) {
    wait(label)
    fail('')
    note('')
    try { await operation() }
    catch(e) {fail(e.message)}
    finally {wait('')}
  }
  useEffect(()=>{run('载入项目',refresh)},[])
  useEffect(()=>{if(source||choice) dialog.current.showModal()},[source,choice])
  function dismiss() {open(null);propose(null);dialog.current.close()}
  async function upload(file) {
    if(!file) return
    allow(false)
    await run('正在解析和编码 '+file.name,async()=>{
      if(!file.size || file.size>32768) throw Error('请上传 1 字节至 32 KiB 的文件')
      const base64=btoa(String.fromCharCode(...new Uint8Array(await file.arrayBuffer())))
      const row=await api(grant?'files/team':'files',{project,file:file.name,base64,
        ...(grant?{recipients}:{})})
      await refresh()
      note(row.file+' · '+row.state)
    })
  }
  function toggle(id) {
    update([])
    choose(picks.includes(id)?picks.filter(v=>v!==id):[...picks,id])
    show(null)
    note('')
  }
  async function watch(id,after) {
    const controller=new AbortController()
    connection.current=controller
    pause(false)
    fail('')
    try {
      const state=await subscribe(session,id,after,controller.signal,event=>update(list=>
        list.some(r=>r.seq===event.seq)?list:[...list,event]))
      start('')
      if(state==='ready') {
        await run('读取私稿',async()=>{
          show((await api('tasks/'+id)).draft)
          await refresh()
          note('私稿已保存')
        })
      } else if(state==='cancelled') note('已取消，未保存私稿')
      else fail('生成失败，请检查资料和本机服务')
    } catch(e) {
      pause(true)
      if(!controller.signal.aborted) fail(e.message)
    }
  }
  async function generate() {
    show(null)
    update([])
    await run('正在登记任务',async()=>{
      const item=await api('jobs',{project,documents:picks},crypto.randomUUID())
      start(item.id)
      void watch(item.id,0)
    })
  }
  function cancelJob() {
    return run('正在取消',async()=>{
      await api('jobs/'+active+'/cancel',{})
      if(paused) void watch(active,steps.at(-1)?.seq??0)
    })
  }
  const labels={registered:'已登记',tickets:'核对工单',retrieval:'检索资料',writing:'写稿',
    verify:'核验',ready:'已保存',failed:'失败',cancelled:'已取消'}
  const read=id=>run('读取原文',async()=>open(await api(path+'/files/'+id)))
  const confirm=()=>run('更新偏好',async()=>{
    const pending=choice
    dismiss()
    save(await api(path+'/preference',{choice:pending,confirm:true}))
    note(pending==='forget'?'已遗忘个人格式要求':'已保存，下次生成生效')
  })
  const reopen=id=>run('打开私稿',async()=>{
    show(null)
    update([])
    const task=await api('tasks/'+id)
    show(task.draft)
    choose([])
    note('已打开历史私稿')
  })
  async function replaceDraft(id) {
    const child=await api('tasks/'+id)
    await refresh()
    update([])
    choose([])
    show(child.draft)
    note('新稿已冻结，请重新核对内容和接收人')
  }
  const ready=view?.files.filter(f=>f.state==='可用').length
  return <main className="shell">
    <div className="intro"><div><h1>周报工作台</h1><p>2026 年 12 月 14 日 — 12 月 20 日　·　上海时间</p></div>
      <label>当前项目 <select aria-label="当前项目" value={project} onChange={e=>setProject(e.target.value)}>
        {session.projects.map(p=><option key={p}>{p}</option>)}</select></label></div>
    <div className="feedback" role="status">{pending||notice}</div>
    {error&&<p role="alert">{error}</p>}
    {view&&project==='OPS'&&<section><h2>OPS 项目</h2><p>此项目暂无资料，周报仅在 PAY 开放。</p></section>}
    {view&&project==='PAY'&&<div className="columns">
      <div className="stack">
        <section><div className="row"><h2>项目资料 <small>{ready} 份可用</small></h2>
          <input type="file" hidden ref={input} accept=".md" onChange={e=>{upload(e.target.files[0]);e.target.value=''}}/>
          <button disabled={!!busy} onClick={()=>input.current.click()}>＋ 上传</button></div>
          <p>选择 1 至 3 份。支持 UTF-8 Markdown，最大 32 KiB。</p>
          {session.user==='林'&&<label className="grant"><input type="checkbox" disabled={!!busy}
            checked={grant} onChange={e=>allow(e.target.checked)}/>
            允许{recipients.join('、')}读取下一份上传原文</label>}
          <ul>{view.files.map(f=>{
            const checked=picks.includes(f.id)
            const ok=f.state==='可用'
            return <li className={checked?'chosen':''} key={f.id}>
              <label><input type="checkbox" aria-label={f.file} checked={checked}
                disabled={!!busy||!ok||(!checked&&picks.length>=3)} onChange={()=>toggle(f.id)}/>
                <span>{f.file}<small className={ok?'ok':'warn'}>{f.state} · v{f.version}</small></span></label>
              {ok&&<button disabled={!!busy} className="link" aria-label={'查看 '+f.file} onClick={()=>read(f.id)}>原文</button>}
            </li>
          })}</ul>
          <button className="primary" disabled={!picks.length||!!busy} onClick={generate}>生成周报私稿 · 已选 {picks.length} 份</button>
        </section>
        {tenant&&<Friday {...{api,run,busy,reopen,refresh}}/>}
        <section><h2>个人偏好</h2><p>当前为{view.preference.first==='risk'?'风险优先':'总数优先'} · {view.preference.from}</p>
          <div className="actions">{[['total','总数优先'],['risk','风险优先'],['forget','遗忘偏好']].map(([id,name])=>
            <button disabled={!!busy} key={id} onClick={()=>propose(id)}>{name}</button>)}</div></section>
      </div>
      <div className="stack">
        <section className="paper"><div className="row"><h2 ref={preview} tabIndex={-1}>周报预览</h2><small>仅本人可见</small></div>
          {(active||steps.length>0)&&<div className="progress">
            <ol aria-label="生成进度" aria-live="polite">{steps.map(e=>
              <li key={e.seq} data-seq={e.seq}>{e.seq} {labels[e.step]}</li>)}</ol>
            {active&&<>
              <p>任务 {active.slice(0,8)} · {paused?'进度已断开，任务仍可能运行':'正在接收进度'}</p>
              <div className="actions">
                {paused?<button onClick={()=>watch(active,steps.at(-1)?.seq??0)}>重新连接</button>:
                  <button onClick={()=>connection.current?.abort()}>断开进度</button>}
                <button disabled={!!pending} onClick={cancelJob}>取消任务</button>
              </div></>}
          </div>}
          {draft?<article>
            <p className="kicker">私稿 {draft.draftId.slice(0,8)} · {draft.snapshot} · {draft.sources.length} 个来源</p>
            <div className="metric">首次完成 <strong>{draft.count}</strong> 项</div>
            <pre>{draft.markdown.split('\n').slice(1).join('\n')}</pre>
            <h3>核对资料</h3><div className="actions">{draft.citations?.map(c=>
              <button key={c.key} disabled={!!busy} onClick={()=>read(c.id)}>{c.file} · 第 {c.page} 页</button>)}</div>
          </article>:active?null:<div className="empty">
            <svg width="108" height="98" viewBox="0 0 108 98" aria-hidden="true">
              <rect x="14" y="13" width="60" height="72" rx="7" transform="rotate(-10 44 49)" fill="#dbd6fb"/>
              <rect x="31" y="6" width="60" height="78" rx="7" fill="white" stroke="#6757d5" strokeWidth="2"/>
              <path stroke="#aba1ec" strokeWidth="4" strokeLinecap="round" d="M45 23h15M45 36h31M45 47h31M45 58h14"/>
              <circle cx="82" cy="71" r="17" fill="#5140c9"/><path d="M74 71l6 6 10-12" stroke="white" fill="none" strokeWidth="3"/>
            </svg><h3>从选择资料开始</h3>
            <p>周报会核对本期事件、阻塞与延期记录。<br/>补充资料仅使用本次勾选的文件。</p></div>}
        </section>
        {tenant&&draft?.citations&&<Timeline key={draft.taskId} task={draft.taskId} {...{api,run,busy}}/>}
        {draft?.citations&&<Edition key={draft.taskId} {...{draft,busy,run,api,session,replaceDraft}}/>}
        <section><div className="row"><h2>已保存的私稿</h2><small>{view.drafts.length} 份</small></div>
          {!view.drafts.length?<p>生成后可在这里重新打开。</p>:view.drafts.map(d=>
            <button key={d.id} disabled={!!busy} className="draft" onClick={()=>reopen(d.id)}>
              <span>私稿 {d.draft.slice(0,8)}</span><small>{new Date(d.created).toLocaleString('zh-CN')}</small>打开</button>)}
        </section>
      </div>
    </div>}
    <dialog aria-labelledby="dialog-title" ref={dialog} onCancel={dismiss}>
      {source&&<><h2 id="dialog-title">{source.file} · v{source.version}</h2>
        {source.pages.map(p=><div key={p.page}><h3>第 {p.page} 页</h3><pre>{p.body}</pre></div>)}</>}
      {choice&&<h2 id="dialog-title">{choice==='forget'?'清除本项目的顺序和详略偏好？':
        '确认以后'+(choice==='risk'?'风险':'总数')+'优先？'}</h2>}
      <div className="actions"><button onClick={dismiss}>{source?'关闭':'取消'}</button>
        {choice&&<button className="primary" onClick={confirm}>确认</button>}</div>
    </dialog>
  </main>
}

createRoot(document.getElementById('root')).render(<App/>)
