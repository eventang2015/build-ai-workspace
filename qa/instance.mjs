// 这个独立进程只服务本次本机走查。父进程持有推理服务。
import { workspace } from '../workbench/workspace.mjs'
import { complete } from '../src/model.ts'
import { writeFileSync } from 'node:fs'
import { fingerprint } from '../src/vector.ts'

if(!process.send) throw Error('请使用 qa/product.mjs')
const [file,log]=process.argv.slice(2)
const calls=[]
await fetch('https://offline.invalid').then(()=>{throw Error('外连探针未被阻断')},()=>{})
const site=await workspace(file,{mode:'qwen',invoke:async(messages,options)=>{
  const start=performance.now()
  const result=await complete(messages,options)
  calls.push({messages,result,ms:Math.round(performance.now()-start)})
  return result
}})
try {
  const {db,origin}=site
  process.send({origin,pid:process.pid})
  await new Promise(resolve=>{
    process.once('message',resolve)
    process.once('disconnect',resolve)
  })
  const vectors=db.prepare(`SELECT c.id,count(*) AS n FROM embeddings e JOIN chunks c ON e.key=c.key
    WHERE c.id LIKE 'U%' AND e.model=? GROUP BY c.id`).all(fingerprint)
  const receipts=db.prepare('SELECT * FROM deliveries ORDER BY created').all()
  const inbox=db.prepare('SELECT * FROM inbox ORDER BY user').all()
  writeFileSync(log,JSON.stringify({pid:process.pid,calls,receipts,inbox,vectors,fingerprint},null,2))
} finally {
  try { await site.close() } finally { if(process.connected) process.disconnect() }
}
