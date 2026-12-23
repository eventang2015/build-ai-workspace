import {useState} from 'react'

export function Comparison({api,path,base,run,busy,save}) {
  const [risk,display]=useState()
  const [data,preview]=useState()
  const investigate=()=>run('核查风险与数字',async()=>{
    display(null)
    display(await api(path+'/risk-review',{base}))
  })
  const act=action=>run('核对比较依据',async()=>{
    preview(null)
    const value=await api(path+'/comparison',{base,action})
    if(value.stage==='saved') save(value.saved)
    else preview(value)
  })
  return <section className="wording" aria-label="周报核查">
    <h2>周报核查 · v4</h2>
    <p>先核查风险，再从 v4 评论转交复核。已复核且尚未交付的原稿可以补入上期数据。</p>
    <div className="actions">
      <button disabled={!!busy} onClick={investigate}>调查风险与完成数</button>
      <button disabled={!!busy} onClick={()=>act('inspect')}>检查上期依据</button>
    </div>
    <div aria-live="polite">
      {risk&&<>
        <h3>调查结果 · 不改原稿</h3>
        {risk.report.lines.map(line=><p key={line}>{line}</p>)}
        <p>{risk.report.unknown}</p>
      </>}
      {data?.stage==='missing'&&<>
        <p>本稿缺少上期依据，不能计算变化。</p>
        <button disabled={!!busy} onClick={()=>act('request')}>登记补数请求</button>
      </>}
      {data?.stage==='requested'&&<>
        <p>已登记。用随课上期明细核对统计口径。</p>
        <button disabled={!!busy} onClick={()=>act('load')}>核验并补入上期</button>
      </>}
      {data?.stage==='loaded'&&<>
        <h3>仅在第三段末尾新增</h3>
        <p>{data.comparison}</p>
        <p>明细来源 PREV v1，快照 C52。引文清单将同步更新，需重新复核。</p>
        <button disabled={!!busy} className="primary" onClick={()=>act('save')}>确认对比并另存 v5</button>
      </>}
    </div>
  </section>
}

export function Recall({api,run,busy,plan,review,digest}) {
  const [checked,tick]=useState(false)
  const withdraw=()=>run('正在撤回',async()=>{
    await api('deliveries/'+plan.receipt+'/retract',{digest,confirm:true})
    review({...plan,withdrawn:true})
  })
  if(plan.withdrawn) return <p role="status">已撤回 v5，保留交付回执。</p>
  return <div className="publication">
    <label><input type="checkbox" checked={checked} disabled={!!busy}
      onChange={e=>tick(e.target.checked)}/>确认关闭六人收件链接，已下载的文件无法追回</label>
    <button disabled={!checked||!!busy} onClick={withdraw}>撤回 v5</button>
  </div>
}
