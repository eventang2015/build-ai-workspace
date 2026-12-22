import { DatabaseSync } from 'node:sqlite'
import { claimReading,composeReading,finishReading } from '../../src/reading.ts'
import assert from 'node:assert/strict'

if(!process.send) throw Error('请从 qa/race.mjs 启动')
const [path,id,worker,mode]=process.argv.slice(2)
const db=new DatabaseSync(path)
db.exec('PRAGMA busy_timeout=5000;PRAGMA foreign_keys=ON')
process.once('message',command=>{
  try {
    assert.equal(command,'go')
    const start=Date.now()
    process.send({trying:true})
    const won=claimReading(db,id,worker)
    const end=Date.now()
    const data={worker,pid:process.pid,start,end,won}
    if(won) {
      const body=composeReading(db,id)
      if(mode==='race') {
        const failure=Error('成果写入后中断')
        assert.throws(()=>finishReading(db,id,worker,body,()=>{
          const n=table=>db.prepare('SELECT count(*) n FROM '+table).get().n
          data.inside=[n('reading_results'),n('reading_receipts')]
          assert.deepEqual(data.inside,[1,0])
          throw failure
        }),e=>e===failure)
      } else data.receipt=finishReading(db,id,worker,body)
    }
    process.send({data})
  } finally {
    db.close()
    process.disconnect()
  }
})
process.send({ready:true})
