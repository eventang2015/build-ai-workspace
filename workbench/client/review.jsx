import {useState,useEffect,useRef} from 'react'
import {Contents} from './edition.jsx'

const names={summary:'摘要',risk:'风险',completed:'已完成',plan:'下周计划',sources:'来源说明'}

export function Review({request,session,link}) {
  const [result,set]=useState()
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [notice,show]=useState('')
  const [block,choose]=useState('summary')
  const [body,write]=useState('')
  const [note,revise]=useState('')
  const [user,select]=useState('陈')
  const api=(...args)=>request(session,...args)
  const list=link==='#reviews'
  const focus=link.startsWith('#comment/')?link.slice(9):''
  const active=useRef(null)
  const message=useRef(null)
  useEffect(()=>{
    if(active.current) {
      active.current.focus({preventScroll:true})
      active.current.scrollIntoView({block:'center'})
    }
  },[focus,!!result])
  useEffect(()=>{
    if(error||notice) message.current?.scrollIntoView({block:'nearest'})
  },[error,notice])
  const path=list?'reviews':focus?'comments/'+focus:'threads/'+link.slice(8)
  async function run(action) {
    wait(true)
    show('')
    fail('')
    try {await action()} catch(e) {fail(e.message)}
    finally {wait(false)}
  }
  useEffect(()=>{
    run(async()=>{
      if(!list && !/^(comments\/[a-f0-9-]{36}|threads\/[a-f0-9-]{36}\/\d+)$/.test(path))
        throw Error('无效链接')
      const data=await api(path)
      set(data)
      if(!list) revise(data.note)
    })
  },[])
  const thread=result&&!list?'threads/'+result.task+'/'+result.version:''
  const add=()=>run(async()=>{
    await api(thread+'/comments',{block,body})
    set(await api(path))
    write('')
    show('已添加评论')
  })
  const hand=id=>run(async()=>{
    await api('comments/'+id+'/assign',{user})
    show('已交给'+user+'复核')
  })
  const approve=()=>run(async()=>{
    const receipt=await api(path+'/approve',{assignment:result.assignment,digest:result.digest,recipients:result.recipients,confirm:true})
    show('已复核 v'+receipt.version+'，等待作者确认交付')
  })
  const save=()=>run(async()=>{
    const saved=await api(thread+'/edit',{base:result.digest,note})
    show('已另存 v'+saved.version+'，本页保留原版')
  })
  const mine=result?.owner===session.user
  return <main className="shell inbox">
    <div className="intro"><h1>{list?'我的待办':'评论与修订'}</h1><a href="#">返回工作台</a></div>
    {result&&(list?<section>
      <h2>需要复核</h2><p><a href="#flows">审核待办</a></p>
      {!result.length?<p>暂无待办</p>:result.map(r=>
        <p key={r.id}><a href={'#comment/'+r.comment}>PAY 周报 v{r.version} · {names[r.block]} · {r.comment.slice(0,8)}</a></p>)}
    </section>:<>
      <Contents {...result} label="讨论原版"/>
      <section className="discussion">
        <h2>v{result.version} 的评论</h2>
        <p>已转入流程的任务请前往 <a href={'#flow/'+result.task}>审核流程</a> 处理。</p>
        <label>评论区块<select value={block} onChange={e=>choose(e.target.value)}>
          {Object.entries(names).map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>评论内容<textarea maxLength={200} value={body} onChange={e=>write(e.target.value)}/></label>
        <button disabled={busy||!body.trim()} onClick={add}>添加评论</button>
        {mine&&<label>复核人<select value={user} onChange={e=>select(e.target.value)}>
          {['陈','访客'].map(u=><option key={u}>{u}</option>)}</select></label>}
        {result.comments.map(c=><div className="comment" key={c.id} data-focused={focus===c.id}>
          <a href={'#comment/'+c.id} ref={focus===c.id?active:null} aria-current={focus===c.id?'location':undefined}>
            {names[c.block]} · {c.actor}</a>
          {focus===c.id&&<strong>　当前批注</strong>}
          <p>{c.body}</p>
          {mine&&<button disabled={busy} onClick={()=>hand(c.id)}>转交这条评论</button>}
        </div>)}
      </section>
      {!mine&&focus&&result.assignment&&result.recipients&&<section className="discussion">
        <h2>复核 v{result.version}</h2>
        <p>请逐段核对事实、人工文字和引文，并确认可供以下六人阅读。</p>
        <p>接收人　{result.recipients.join('、')}</p>
        <button className="primary" disabled={busy} onClick={approve}>确认本版及六人名单</button>
      </section>}
      <section className="discussion">
        <h2>基于 v{result.version} 另存</h2>
        <label>修改说明<textarea maxLength={100} value={note} onChange={e=>revise(e.target.value)}/></label>
        <button className="primary" disabled={busy||!note.trim()||note===result.note} onClick={save}>提交修订</button>
      </section>
    </>)}
    {notice&&<p ref={message} role="status">{notice}</p>}
    {error&&<p ref={message} role="alert">{error}</p>}
  </main>
}
