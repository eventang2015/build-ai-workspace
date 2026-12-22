import { fork } from 'node:child_process'
import type { Source } from '../../src/paged.ts'
export type Trial='normal'|'append'|'drift'|'gap'|'conflict'|'timeout'|'unknown'

export async function issues(path:string,trial:Trial='normal') {
  const child=fork(new URL('./issues.mjs',import.meta.url),[path,trial])
  const exited=new Promise<number|null>((resolve,reject)=>{
    child.once('exit',resolve)
    child.once('error',reject)
  })
  try {
    const source=await Promise.race([
      new Promise<Source>(resolve=>child.once('message',resolve)),
      exited.then(()=>{throw Error('工单服务启动失败')})
    ])
    return {source,close:async()=>{
      if(child.connected) child.disconnect()
      if(await exited!==0) throw Error('工单服务异常退出')
    }}
  } catch(error) {
    if(child.connected) child.disconnect()
    throw error
  }
}
