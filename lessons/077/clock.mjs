import { fork } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

export async function shift(dir,name,method) {
  const log=join(dir,name+'.json')
  const child=fork(new URL('./shift.mjs',import.meta.url),[dir,name,log,method],{timeout:240000})
  await new Promise((resolve,reject)=>{
    child.once('error',reject)
    child.once('exit',code=>code===0?resolve():reject(Error('审批进程失败 '+code)))
  })
  const data=JSON.parse(readFileSync(log))
  assert.equal(data.pid,child.pid)
  return data
}
