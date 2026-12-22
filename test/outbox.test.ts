import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewSample as setup } from '../lessons/075/sample.ts'
import { DatabaseSync } from 'node:sqlite'
import { pending,consume,initReceiver,acknowledge,withdrawLink } from '../src/outbox.ts'
import { advance } from '../src/workflow.ts'
import { KeyConflict } from '../src/team.ts'
import { initSharing,deliver,recipients,receive } from '../src/sharing.ts'
import { ReportDenied } from '../src/errors.ts'

test('076 收件失败一并回滚，原业务键重试只产生一个发布事件，撤回立即禁读',async t=>{
  const {db,a,b,id,start}=await setup(t)
  const ref={digest:start.digest,version:4}
  advance(db,a,id,{...ref,action:'submit',id:'ask'})
  const body={digest:ref.digest,recipients,confirm:true} as const
  advance(db,b,id,{...ref,...body,action:'approve',id:'yes'})
  db.exec(`CREATE TRIGGER stop_delivery BEFORE INSERT ON inbox WHEN new.user='何'
    BEGIN SELECT RAISE(ABORT,'收件失败'); END;`)
  assert.throws(()=>deliver(db,a,id,body),/收件失败/)
  for(const key of ['deliveries','delivery_links','inbox','delivery_outbox'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+key).get()?.n,0)
  db.exec('DROP TRIGGER stop_delivery')
  const receipt=deliver(db,a,id,body)
  assert.deepEqual(deliver(db,a,id,body),receipt)
  assert.equal(db.prepare('SELECT count(*) n FROM delivery_outbox').get()?.n,1)
  const event=pending(db)!
  assert.equal(event.delivery,receipt.id)
  acknowledge(db,event,'r1')
  assert.throws(()=>acknowledge(db,event,'r2'),KeyConflict)
  assert.equal(pending(db),undefined)
  withdrawLink(db,a,event.delivery)
  initSharing(db)
  assert.equal(pending(db)?.kind,'withdrawn')
  assert.deepEqual(deliver(db,a,id,body),receipt)
  assert.equal(db.prepare('SELECT count(*) n FROM delivery_outbox').get()?.n,2)
  assert.equal(pending(db)?.kind,'withdrawn')
  assert.throws(()=>receive(db,b,event.delivery),ReportDenied)
})

test('076 消费与去重同事务，重放不能换载荷，迟到的发布不恢复链接',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  initReceiver(db)
  const event={id:'withdraw',delivery:'one',revision:2,kind:'withdrawn'} as const
  db.exec("CREATE TRIGGER stop BEFORE INSERT ON seen BEGIN SELECT RAISE(ABORT,'中断'); END;")
  assert.throws(()=>consume(db,event),/中断/)
  assert.equal(db.prepare('SELECT count(*) n FROM notifications').get()?.n,0)
  db.exec('DROP TRIGGER stop')
  const receipt=consume(db,event).receipt
  assert.deepEqual(consume(db,event),{receipt,state:'duplicate'})
  assert.throws(()=>consume(db,{...event,delivery:'two'}),KeyConflict)
  assert.equal(consume(db,{...event,id:'older',kind:'published',revision:1}).state,'stale')
  assert.equal(db.prepare('SELECT writes FROM notifications').get()?.writes,1)
  assert.equal(db.prepare('SELECT active FROM notifications').get()?.active,0)
})
