import { fork } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'

export async function exercise(path,db,id,mode) {
  const duration=1600
  const kids=[]
  async function start(name) {
    const child=fork(new URL('./participant.mjs',import.meta.url),[path,name,String(duration)],{timeout:40000})
    const exit=once(child,'exit')
    kids.push({child,exit})
    async function call(cmd) {
      const response=Promise.race([
        once(child,'message').then(([data])=>data),
        exit.then(()=>{throw Error('演练执行者过早退出')})
      ])
      if(cmd) child.send(cmd)
      return response
    }
    assert.ok((await call()).ready)
    return {call,child,exit}
  }
  try {
    const a=await start('A'),b=await start('B')
    const first=await a.call('take')
    assert.deepEqual(first.lease,{id,worker:'A',attempt:1})
    await sleep(duration+300)
    assert.deepEqual(await b.call('take'),{busy:true})
    const row=()=>db.prepare('SELECT * FROM reading_runs WHERE job=?').get(id)
    const healthy=row()
    assert.ok(healthy.beat>healthy.started)
    let signal=null,ticks=null
    if(mode==='pause') {
      ticks=(await a.call('pause')).ticks
      assert.ok(ticks>0)
    } else {
      // 只终止这次演练用 fork 启动的子进程对象。
      assert.ok(a.child.kill('SIGKILL'))
      signal=await a.exit
      assert.ok(signal[0]!==0||signal[1])
    }
    const before=row()
    await sleep(Math.max(0,before.expires-Date.now()+80))
    const second=await b.call('take')
    assert.deepEqual(second.lease,{id,worker:'B',attempt:2})
    const {receipt}=await b.call('finish')
    assert.ok(receipt)
    const stale=mode==='pause'?await a.call('finish'):null
    if(stale) assert.equal(stale.denied,true)
    const history=db.prepare('SELECT * FROM reading_history WHERE job=?').all(id)
    assert.equal(history.length,1)
    assert.equal(history[0].reason,'expired')
    assert.ok(history[0].ended>=before.expires)
    const current=row()
    assert.equal(current.worker,'B')
    assert.equal(current.error,null)
    assert.ok(current.ended)
    return {mode,duration,first,healthy,ticks,signal,before,second,receipt,stale,history,current}
  } finally {
    for(const {child} of kids) if(child.connected) child.disconnect()
    await Promise.all(kids.map(({exit})=>exit))
  }
}
