import { DatabaseSync } from 'node:sqlite'
import { take,renew,settle,LostLease } from '../../src/reading-queue.ts'
import { composeReading } from '../../src/reading.ts'

if(!process.send) throw Error('请从 qa/lease.mjs 启动')
const [file,name,ms]=process.argv.slice(2)
const duration=Number(ms)
const db=new DatabaseSync(file)
db.exec('PRAGMA busy_timeout=5000;PRAGMA foreign_keys=ON')
let lease,text,timer
let ticks=0
process.on('disconnect',()=>{clearInterval(timer);db.close()})
process.on('message',cmd=>{
  if(cmd==='take') {
    lease=take(db,name,duration)
    if(!lease) return process.send({busy:true})
    text=composeReading(db,lease.id)
    timer=setInterval(()=>{
      if(!renew(db,lease,duration)) throw Error('续期失败')
      ticks++
    },Math.floor(duration/4))
    return process.send({lease,pid:process.pid})
  }
  if(cmd==='pause') {
    clearInterval(timer)
    return process.send({ticks})
  }
  if(cmd==='finish') {
    clearInterval(timer)
    try {
      const receipt=settle(db,lease,text)
      return process.send({receipt,ticks})
    } catch(e) {
      if(!(e instanceof LostLease)) throw e
      return process.send({denied:true,ticks})
    }
  }
  throw Error('无此演练动作')
})
process.send({ready:true})
