import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {tiny,qwen} from './score.ts'
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const local=process.argv[2]==='--local'
const data=local?{tiny:read('.local/paired.json').results,qwen:read('.local/blind.json')}:
  read(new URL('observed.json',import.meta.url))
const t=tiny(data.tiny), q=qwen(data.qwen)
function pair(model,old,next,unit,pass){
  const a=old.result.falseAlarm,b=next.result.falseAlarm
  const newFP=b.filter(id=>!a.includes(id)),fixed=a.filter(id=>!b.includes(id))
  const deltaFP=b.length-a.length
  assert.equal(newFP.length-fixed.length,deltaFP)
  const regression=Array.isArray(next.newErrors)?next.newErrors.length:next.newErrors
  console.log(model,old.method,'->',next.method,{newFP,fixed,deltaFP,regression,unit,pass})
  return [deltaFP,regression,pass]
}
const table=[pair('Tiny',t.reports[0],t.reports[1],'预测位置',t.pass),
  pair('Qwen',q[0],q[1],'旧题',q[1].pass),pair('Qwen',q[1],q[2],'旧题',q[2].pass)]
if(!local)assert.deepEqual(table,[[3,39,false],[5,0,false],[3,0,false]])
