import { DatabaseSync } from 'node:sqlite'
import { initReceiver,consume } from '../src/outbox.ts'
if(!process.send) throw Error('请使用发件箱轮询进程')
const db=new DatabaseSync(process.argv[2])
initReceiver(db)
process.on('message',event=>process.send({id:event.id,...consume(db,event)}))
process.on('disconnect',()=>db.close())
process.send({ready:true})
