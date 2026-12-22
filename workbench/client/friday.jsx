import {useState,useEffect} from 'react'

const labels={queued:'排队中',ready:'私稿已保存',stopped:'已停止',failed:'执行失败'}
export function Friday({api,run,busy,reopen,refresh}) {
  const [info,set]=useState()
  const [zone,time]=useState('Asia/Shanghai')
  const [trigger,choose]=useState('friday')
  const [total,once]=useState(false)
  const [error,fail]=useState('')
  function display(result) {
    set(result)
    if(result.rule) {
      time(result.rule.zone)
      choose(result.rule.trigger)
    }
  }
  useEffect(()=>{
    let mounted=true
    api('subscription').then(x=>{if(mounted) display(x)}).catch(e=>{if(mounted) fail(e.message)})
    return ()=>{mounted=false}
  },[])
  const act=(path,input)=>run('正在核对订阅',async()=>{
    display(await api(path,input))
    fail('')
    await refresh()
  })
  const active=info?.rule?.active===1
  return <section className="friday" aria-labelledby="friday">
    <div className="row"><h2 id="friday">周五私稿</h2>
      <button disabled={!!busy} onClick={()=>act('subscription')}>刷新订阅</button></div>
    <p>演练 12 月 25 日，使用上一周的工单和 KEEP 资料。只提醒本人，不会自动发布。</p>
    {error&&<p role="alert">{error}</p>}
    {info&&<>
      <label>订阅时区<select value={zone} disabled={active||!!busy} onChange={e=>time(e.target.value)}>
        <option value="Asia/Shanghai">上海时间</option><option value="UTC">UTC</option>
      </select></label>
      <label>触发条件<select value={trigger} disabled={active||!!busy} onChange={e=>choose(e.target.value)}>
        <option value="friday">周五 09 时</option><option value="issue">周五 09–18 时 · 103 更新</option>
      </select></label>
      {active&&<label><input type="checkbox" checked={total} disabled={!!busy}
        onChange={e=>once(e.target.checked)}/> 仅本次总数优先</label>}
      <div className="actions">
        {active?<><button disabled={!!busy} onClick={()=>act('subscription/replay',{total})}>演练一次触发</button>
          <button disabled={!!busy} onClick={()=>act('subscription',{active:false})}>退订</button></>:
          <button disabled={!!busy} onClick={()=>act('subscription',{trigger,zone,active:true})}>确认订阅</button>}
      </div>
      <div aria-live="polite">{info.jobs.map(job=><div className="friday-job" key={job.id}>
        <b>{job.period} · {labels[job.state]}</b>
        {job.reminded===1&&<p>个人提醒 · 请核对私稿</p>}
        {job.task?<button disabled={!!busy} onClick={()=>reopen(job.task)}>打开任务 {job.task}</button>:
          <p>订阅任务 {job.id}</p>}
      </div>)}</div>
    </>}
  </section>
}
