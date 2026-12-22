import { issues } from '../lessons/078/launch.ts'
import { collect } from '../src/paged.ts'
import { InvalidRequest,ReportDenied } from '../src/errors.ts'
import { subscription,receiveTick,executeDraft,notify } from '../src/subscriptions.ts'

// 仅供随课快照。时钟与更新事件均为固定样本，不能由网页指定时间或查询地址。
export async function replay(team,token,input) {
  const {db,submit,track,afterQueued}=team
  const {rule}=subscription(db,token)
  if(!rule?.active) throw new ReportDenied()
  if(!input||Object.keys(input).join()!=='total'||typeof input.total!=='boolean')
    throw new InvalidRequest('请确认本次顺序')
  const event={id:rule.trigger+'-'+rule.zone+'-20261225',kind:rule.trigger,
    at:Date.parse('2026-12-25T09:05:00'+(rule.zone==='UTC'?'Z':'+08:00')),
    ...(input.total?{first:'total'}:{})}
  if(rule.trigger==='issue') {
    const source=await issues(':memory:')
    try {
      const {rows}=await collect(source.source)
      const ticket=rows?.find(r=>r.id==='PAY-103')
      if(!ticket||ticket.status!=='阻塞'||ticket.source!=='D'||ticket.version!==1)
        throw new InvalidRequest('更新事件与工单不符')
      event.ticket=ticket.id
    } finally {await source.close()}
  }
  const current=subscription(db,token)
  if(current.rule?.revision!==rule.revision) throw new ReportDenied()
  const id=receiveTick(db,token,event)
  if(id) track((async()=>{
    if(afterQueued) await afterQueued(id)
    await executeDraft(db,token,id,submit)
    notify(db,token,id)
  })())
  return subscription(db,token)
}
