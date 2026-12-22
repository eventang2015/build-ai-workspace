import { DatabaseSync } from 'node:sqlite'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { acknowledge,pending } from '../src/outbox.ts'

export async function relay(file,target,mode,stopped=()=>false) {
  const db=new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000')
  const child=fork(new URL('./consumer.mjs',import.meta.url),[target])
  const exited=once(child,'exit')
  async function next(send) {
    const reply=once(child,'message',{signal:AbortSignal.timeout(15000)})
    if(send) child.send(send)
    return (await reply)[0]
  }
  const results=[]
  try {
    if(!(await next()).ready) throw Error('接收方未就绪')
    if(mode==='reverse') {
      const delayed=db.prepare(`SELECT id,delivery,kind,revision FROM delivery_outbox
        ORDER BY revision DESC,rowid`).all()
      for(const event of delayed) results.push(await next(event))
      return {pid:process.pid,consumer:child.pid,results}
    }
    while(!stopped()) {
      const message=pending(db)
      if(!message) {
        if(mode!=='loop') break
        await sleep(400)
        continue
      }
      if(mode==='before') break
      const reply=await next(message)
      if(reply.id!==message.id||!reply.receipt) throw Error('消费回执不匹配')
      if(mode!=='after') acknowledge(db,message,reply.receipt)
      if(mode!=='loop') results.push(reply)
      if(mode==='after') break
    }
    return {pid:process.pid,consumer:child.pid,results}
  } finally {
    db.close()
    if(child.connected) child.disconnect()
    const [code]=await exited
    if(code!==0) throw Error('接收进程退出异常')
  }
}

// 日常工作台与演练共用同一投递循环。故障点只能由本机脚本设置。
if(import.meta.main) {
  if(!process.send) throw Error('请从工作台或演练入口运行')
  const [source,target,mode]=process.argv.slice(2)
  let stop=false
  process.on('disconnect',()=>{stop=true})
  process.on('message',m=>{if(m==='stop') stop=true})
  try {
    const data=await relay(source,target,mode,()=>stop)
    if(process.connected) process.send(data)
  } finally {if(process.connected) process.disconnect()}
}
