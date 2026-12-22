import { useState } from 'react'

const status={complete:'已核对',budget:'额度不足',unsupported:'配置不适用',unavailable:'不可用',
  limited:'受到限流',sent:'已尝试，结果未核实',stopped:'已停止'}
const titles={draft:'生成全程',waiting:'排队',run:'处理',list:'工单列表',detail:'工单详情',
  retrieve:'资料检索',model:'模型请求',verify:'统计核对',approve:'审批',
  handoff:'交接检查',handoffSearch:'交接检索',handoffModel:'交接请求',handoffCheck:'交接核对'}

export function Timeline({task,api,run,busy}) {
  const [record,set]=useState()
  const refresh=()=>run('查询处理记录',async()=>{
    set(undefined)
    set(await api('tasks/'+task+'/trace'))
  })
  const rows=record?.rows
  return <section className="timeline" aria-label="处理记录">
    <div className="row"><h2>处理记录</h2><button disabled={!!busy} onClick={refresh}>查询处理记录</button></div>
    <p>任务 {task} · 只保留本次运行的最近记录</p>
    {record&&(!rows.length?<p>本次运行没有这份记录。请另查业务回执。</p>:<>
      <p>追踪号 {rows[0].traceId}{record.partial&&' · 较早步骤已移除'}</p>
      <p>各步从第一条记录开始计时。处理时间已包含内部请求，请勿重复相加。</p>
      <ol>{rows.map(row=><li key={row.spanId}>
        <span>{titles[row.name]}{row.failed?' · 异常':''}
          {row.name==='verify'&&row.value===0?' · 程序更正':''}
          {row.name==='retrieve'?' · '+row.value+' 条':''}
          {row.name==='handoffSearch'?(row.value?' · 命中':' · 缺失'):''}
          {row.name==='handoffCheck'?(row.value?' · 相符':' · 不符'):''}</span>
        <small>{row.version}</small>
        <span>+{Math.round(row.start-rows[0].start)} ms</span>
        <b>{row.ms.toFixed(1)} ms</b>
      </li>)}</ol>
      {record.attempts?.length>0&&<>
        <h3>模型配置与用量</h3>
        <p>同一本机 Qwen · 窗口 / 输出上限 · 实际输入 / 输出</p>
        <ol className="routes">{record.attempts.map((item,i)=><li key={i}>
          <span>{item.kind==='weekly'?'周报':'调查'} · {item.profile}</span>
          <small>{item.window} / {item.cap} · {status[item.status]}</small>
          <span>{item.input??'—'} / {item.output??'—'}</span>
          <b>{item.ms.toFixed(1)} ms</b>
        </li>)}</ol>
      </>}
    </>)}
  </section>
}
