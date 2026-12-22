import { useState } from 'react'

export function Publication({api,run,busy,delivery,digest}) {
  const path='deliveries/'+delivery+'/publication'
  const [item,show]=useState()
  const [checked,check]=useState(false)
  const refresh=()=>run('查询受控链接',async()=>{
    show((await api(path)).publication)
    check(false)
  })
  const apply=(action)=>run('办理受控链接',async()=>{
    check(false)
    try {show(await api(path,{action,digest,confirm:true}))}
    catch(error) {show(undefined);throw error}
  })
  const closed=item?.stopped&&item.grant?.revision===2&&item.notice?.revision===2
  const sent=item&&!item.stopped&&item.grant?.revision===1&&item.notice?.receipt
  return <section className="publication" aria-label="受控链接">
    <h3>受控链接 · v4</h3>
    <p>只向上述六人开放。本机通知台登记一次送达，不发送外部消息。</p>
    <button onClick={refresh} disabled={!!busy}>查询发布记录</button>
    {item===null&&<button disabled={!!busy} onClick={()=>apply('publish')}>确认发布受控链接</button>}
    {item&&<>
      <p role="status">{closed?'已撤回':item.stopped?'已停止访问，等待补偿':sent?'已发布':'发布未完成'}
      　· 权限版本 {item.grant?.revision??'未登记'}</p>
      {item.grant?.revision===1&&!item.stopped&&<a href={'#published/'+item.id}>收件人专用链接</a>}
      {item.notice?.receipt&&<p>通知回执 {item.notice.receipt}</p>}
      {item.notice?.correction&&<p>更正回执 {item.notice.correction}</p>}
      {!item.stopped&&!sent&&<button disabled={!!busy} onClick={()=>apply('publish')}>按原编号继续发布</button>}
      {!closed&&<>{!item.stopped&&<label>
        <input type="checkbox" checked={checked} onChange={e=>check(e.target.checked)}/>
        同时撤回原收件链接。已读内容和下载件无法收回。
      </label>}
      <button disabled={!!busy||(!item.stopped&&!checked)} onClick={()=>apply('withdraw')}>
        {item.stopped?'继续完成撤回':'撤回链接与收件'}</button></>}
    </>}
  </section>
}
