import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const {missing,stale,restored,verified,storageMs,ready,verifiedMs}=doc.proof??doc
assert.deepEqual([missing,stale],['停止','停止'])
assert.equal(restored.revoked,1)
assert.deepEqual(restored.first,{before:0,after:1,count:2})
assert.deepEqual(restored.retry,{before:1,after:1,count:2})
assert.deepEqual(verified.results,[403,403,200,200])
assert.deepEqual([verified.oldSession,verified.delivered,verified.pending,verified.writes],[401,1,1,1])
const parts=[storageMs,ready-storageMs,verifiedMs-ready]
assert.ok(parts.every(n=>Number.isFinite(n) && n>=0))
assert.equal(parts.reduce((a,b)=>a+b),verifiedMs)
console.log('CLOCKS PASS 存储、启动、核验 ms',parts,'至核验',verifiedMs,'通知写入',verified.writes)
