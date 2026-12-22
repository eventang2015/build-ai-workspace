import { DatabaseSync } from 'node:sqlite'
import { setTimeout as sleep } from 'node:timers/promises'
import { composeReading } from '../src/reading.ts'
import { take,settle } from '../src/reading-queue.ts'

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
    const job=take(db,worker)
    if(!job) {await sleep(150);continue}
    try {
      const text=composeReading(db,job.id)
      // 仅用于可重复观察两个执行区间，不占写锁和模型槽。
      if(Number(pause)) await sleep(Number(pause))
      settle(db,job,text)
    } catch(error) {
      db.prepare("UPDATE reading_runs SET ended=?,error='failed' WHERE job=? AND worker=? AND ended IS NULL")
        .run(Date.now(),job.id,worker)
      console.error('阅读版需检查',job.id,error.name)
    }
  }
} finally {
  db.close()
  if(process.connected) process.disconnect()
}
