import { DatabaseSync } from 'node:sqlite'
import { fork } from 'node:child_process'
import assert from 'node:assert/strict'

// 这条连接只控制同时起跑，从不写业务数据。
export function holdStart(path) {
  const db=new DatabaseSync(path)
  try {
    db.exec('BEGIN IMMEDIATE')
    return {
      release(){ db.exec('ROLLBACK') },
      close(){ db.close() }
    }
  } catch(error) {
    db.close()
    throw error
  }
}

export async function compete(path,id,workers,mode) {
  const pool=[]
  const gate=mode==='race'?holdStart(path):null
  let ready=0,trying=0,timer
  try {
    const result=await Promise.all(workers.map(name=>new Promise((resolve,reject)=>{
      const child=fork(new URL('./runner.mjs',import.meta.url),[path,id,name,mode],{timeout:30000})
      pool.push(child)
      let data
      child.on('error',reject)
      child.on('message',m=>{
        if(m.ready&&++ready===workers.length) for(const c of pool) c.send('go')
        if(gate&&m.trying&&++trying===workers.length) {
          timer=setTimeout(()=>{
            try {gate.release()} catch(e){reject(e)}
          },80)
        }
        if(m.data) data=m.data
      })
      child.on('exit',(code,signal)=>{
        if(code!==0||!data) reject(Error(name+' 执行失败 '+(signal??code)))
        else resolve(data)
      })
    })))
    assert.equal(result.filter(r=>r.won).length,1)
    if(gate) assert.ok(Math.max(...result.map(r=>r.start))<Math.min(...result.map(r=>r.end)))
    return result
  } finally {
    clearTimeout(timer)
    gate?.close()
    for(const c of pool) if(c.exitCode===null&&c.signalCode===null) c.kill()
  }
}

export function counts(db) {
  const n=table=>db.prepare('SELECT count(*) n FROM '+table).get().n
  return [n('reading_jobs'),n('reading_results'),n('reading_receipts')]
}
