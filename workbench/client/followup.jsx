import {useState,useEffect} from 'react'

const stages={proposed:'等待操作审批',approved:'操作已批准',sending:'已登记，结果待核对',
  manual:'待人工核实，请勿重建',done:'已查到工单'}
export function Followup({path,session,request,record}) {
  const [data,set]=useState()
  const [target,choose]=useState('PAY')
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const order=data?.order
  const state=order?.state
  const editable=!order||state==='proposed'||state==='approved'
  async function load(action) {
    wait(true)
    fail('')
    try {
      const params=action?{action,approval:data.approval,version:data.version,digest:data.digest,
        title:data.title,target,operation:order?.operation??null,confirm:true}:undefined
      const info=await request(session,path+'/followup',params)
      if(info.digest!==record.digest||info.approval!==record.approval) throw Error('请刷新审核状态')
      set(info)
      choose(info.order?.target??'PAY')
    } catch(e) {set(null);fail(e.message)}
    finally {wait(false)}
  }
  useEffect(()=>{void load()},[])
  return <section aria-label="跟进工单" className="followup">
    <div className="row"><h2>跟进工单 · 本机测试</h2>
      <button disabled={busy} onClick={()=>load()}>刷新工单</button></div>
    {error&&<p role="alert">{error}</p>}
    {data&&<>
      <p>周报 v{data.version} · {data.title}</p>
      <p>周报批准号 {data.approval}</p>
      {order&&<div aria-live="polite">
        <b>{stages[state]} · {order.target}</b>
        <p>操作号 {order.operation}</p>
        {order.approver&&<p>操作审批人 {order.approver}</p>}
        {order.receipt&&<><p>工单 {order.ticket}</p><p>测试回执 {order.receipt}</p></>}
      </div>}
      {data.owner&&editable&&<label>测试目标
        <select disabled={busy} value={target} onChange={e=>choose(e.target.value)}>
          <option>PAY</option><option>PAY-QA</option>
        </select>
      </label>}
      <div className="actions">
        {data.owner&&editable&&target!==order?.target&&
          <button disabled={busy} onClick={()=>load('propose')}>{order?'重新申请审批':'申请创建工单'}</button>}
        {!data.owner&&state==='proposed'&&
          <button disabled={busy} onClick={()=>load('approve')}>批准上述工单参数</button>}
        {data.owner&&state==='approved'&&target===order.target&&
          <button className="primary" disabled={busy} onClick={()=>load('create')}>确认创建测试工单</button>}
        {data.owner&&(state==='manual'||state==='sending')&&
          <button disabled={busy} onClick={()=>load('check')}>只查原操作号</button>}
      </div>
    </>}
  </section>
}
