import { InvalidRequest } from '../../src/errors.ts'
import { TemporaryTimeout } from '../../src/reading-failure.ts'
import { composeReading } from '../../src/reading.ts'
import { executeOne } from '../../workbench/reading-worker.mjs'
import { setTimeout as sleep } from 'node:timers/promises'
import { DatabaseSync } from 'node:sqlite'

// 独立演练进程。只能在测试脚本中指定故障，网页请求不能设置错误类型。
if(!process.send) throw Error('请运行 qa/recovery.mjs')
const [path,mode]=process.argv.slice(2)
const db=new DatabaseSync(path)
db.exec('PRAGMA foreign_keys=ON;PRAGMA busy_timeout=5000')
const calls=[]
try {
  const result=await executeOne(db,'exercise-'+process.pid,async(job,signal)=>{
    const entry={attempt:job.attempt,when:Date.now(),mode}
    calls.push(entry)
    if(mode==='invalid') throw new InvalidRequest('演练参数缺失')
    if(mode==='timeout') throw new TemporaryTimeout('演练超时')
    const text=composeReading(db,job.id)
    if(mode==='hold') {
      process.send({waiting:true})
      try {await sleep(20000,null,{signal})}
      catch(e) {
        if(!signal.aborted) throw e
        entry.interrupted=true
        throw e
      }
    }
    return text
  })
  process.send({result,calls})
} finally {db.close();process.disconnect()}
