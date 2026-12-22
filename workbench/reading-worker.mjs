import { DatabaseSync } from 'node:sqlite'
import { setTimeout as sleep } from 'node:timers/promises'
import { composeReading } from '../src/reading.ts'
import { take,settle,renew,leaseMs,LostLease } from '../src/reading-queue.ts'
import { recordFailure } from '../src/reading-failure.ts'

// 工具只调用一次，错误分类和重新投递由调度器负责。
export async function executeOne(db,worker,tool) {
  const job=take(db,worker)
  if(!job) return
  const controller=new AbortController()
  let next=Date.now()+leaseMs/3
  const timer=setInterval(()=>{
    try {
      const active=db.prepare(`SELECT 1 FROM reading_runs WHERE job=? AND worker=? AND attempt=?
        AND ended IS NULL AND expires>?`).get(job.id,job.worker,job.attempt,Date.now())
      if(!active) return controller.abort(new LostLease())
      if(Date.now()>=next) {
        if(!renew(db,job)) return controller.abort(new LostLease())
        next=Date.now()+leaseMs/3
      }
    } catch(error) {controller.abort(error)}
  },150)
  try {
    const body=await tool(job,controller.signal)
    controller.signal.throwIfAborted()
    return {job,state:'complete',receipt:settle(db,job,body)}
  } catch(error) {
    const reason=controller.signal.aborted?controller.signal.reason:error
    if(reason instanceof LostLease) return {job,state:'stopped'}
    try {
      const state=recordFailure(db,job,reason)
      if(state==='manual') console.error('阅读版需检查',job.id,reason?.name)
      return {job,state}
    } catch(e) {
      if(e instanceof LostLease) return {job,state:'stopped'}
      throw e
    }
  } finally {clearInterval(timer)}
}

if(import.meta.main) {
  if(!process.send) throw Error('请由本机调度器启动')
  const [path,worker,pause]=process.argv.slice(2)
  const db=new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout=5000;PRAGMA foreign_keys=ON')
  let stopping=false
  process.on('message',m=>{if(m==='stop') stopping=true})
  process.on('disconnect',()=>{stopping=true})
  try {
    process.send('ready')
    while(!stopping) {
      const result=await executeOne(db,worker,async(job,signal)=>{
        const text=composeReading(db,job.id)
        if(Number(pause)) await sleep(Number(pause),null,{signal})
        return text
      })
      if(!result) await sleep(150)
    }
  } finally {
    db.close()
    if(process.connected) process.disconnect()
  }
}
