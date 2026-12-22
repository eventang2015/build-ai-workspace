import { fork } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { limit } from '../src/reading-queue.ts'

export async function startWorkers(path,pause=0) {
  if(!Number.isSafeInteger(pause)||pause<0||pause>30000) throw Error('演练等待时间无效')
  const pool=[]
  const close=async()=>{
    for(const {child} of pool) if(child.connected) child.send('stop')
    const codes=await Promise.all(pool.map(item=>item.exit))
    if(codes.some(code=>code!==0)) throw Error('阅读版执行进程异常退出')
  }
  try {
    for(let i=0;i<limit;i++) {
      const name='W'+(i+1)+'-'+randomUUID()
      const child=fork(new URL('./reading-worker.mjs',import.meta.url),[path,name,String(pause)])
      const exit=new Promise(resolve=>{
        child.once('exit',resolve)
        child.once('error',()=>resolve(-1))
      })
      pool.push({child,exit})
      await new Promise((resolve,reject)=>{
        child.once('message',m=>m==='ready'?resolve():reject(Error('启动失败')))
        exit.then(()=>reject(Error('执行进程提前退出')))
      })
    }
    return {close}
  } catch(e) {
    try {await close()} catch(cause){throw new AggregateError([e,cause])}
    throw e
  }
}
