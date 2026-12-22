import { fork } from 'node:child_process'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

export async function dispatch(path,mode,interrupt) {
  const child=fork(new URL('./exercise.mjs',import.meta.url),[path,mode],{timeout:40000})
  const messages=[]
  let callback
  await new Promise((resolve,reject)=>{
    child.once('error',reject)
    child.on('message',m=>{
      if(m.waiting) {
        callback=Promise.resolve().then(interrupt)
        callback.catch(reject)
      } else messages.push(m)
    })
    child.once('exit',code=>code===0?resolve():reject(Error('演练退出 '+code)))
  }).finally(()=>{if(child.exitCode===null&&child.signalCode===null) child.kill()})
  await callback
  assert.equal(messages.length,1)
  assert.equal(messages[0].calls.length,1)
  return messages[0]
}

export async function untilDue(db,id) {
  const {due,changed}=db.prepare("SELECT due,changed FROM reading_controls WHERE job=? AND state='retry'").get(id)
  await sleep(Math.max(0,due-Date.now()+5))
  return due-changed
}
