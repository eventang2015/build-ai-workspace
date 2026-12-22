import {useEffect,useState} from 'react'

const label={queued:'排队中',working:'生成中',complete:'已完成',attention:'需检查'}

export function Readings({delivery,session,request}) {
  const [items,set]=useState([])
  const [message,show]=useState('')
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  const [epoch,refresh]=useState(0)
  useEffect(()=>{
    let active=true,timer
    async function update() {
      try {
        const list=await request(session,'readings')
        if(!active) return
        set(list)
        fail('')
        if(list.some(x=>['queued','working'].includes(x.state))) timer=setTimeout(update,450)
      } catch(e) {
        if(active) {set([]);fail(e.message)}
      }
    }
    update()
    return ()=>{active=false;clearTimeout(timer)}
  },[epoch,session,request])
  async function submit() {
    wait(true)
    show('')
    fail('')
    try {
      const {id}=await request(session,'readings',{delivery})
      show('已登记任务 '+id.slice(0,8)+'。重复申请会沿用原任务。')
      refresh(x=>x+1)
    } catch(e) {fail(e.message)} finally {wait(false)}
  }
  return <section className="reading" aria-labelledby="mine">
    <h2 id="mine">我的周报任务</h2>
    <p>阅读版保留本次周报的原文和引文，只有你能在这里打开。</p>
    <div className="actions">
      {delivery&&<button className="primary" onClick={submit} disabled={busy}>生成个人阅读版</button>}
      <button className="link" onClick={()=>refresh(x=>x+1)}>刷新任务</button>
    </div>
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert">{error}</p>}
    {!items.length&&!error&&<p>暂无可见任务</p>}
    {items.map(item=><article key={item.id}>
      <p>任务 {item.id.slice(0,8)} · <b aria-live="polite">{label[item.state]}</b></p>
      {item.state==='complete'&&<details>
        <summary>打开阅读版</summary>
        <pre>{item.body}</pre>
        <p>成功回执 {item.receipt}</p>
      </details>}
    </article>)}
  </section>
}
