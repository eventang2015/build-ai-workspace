import { once } from 'node:events'
import { join } from 'node:path'
import { assets } from '../workbench/workspace.mjs'
import { startTeam } from '../workbench/team.mjs'
import { openEncoder } from '../encoder/runtime.mjs'
import { complete } from '../src/model.ts'

const name=process.argv[2]
if(!process.send||!/^graduate-[a-zA-Z0-9]{6}$/.test(name)) throw Error('仅供毕业演练启动')
const file=join('.local',name,'north.sqlite')
const calls=[]
const engine={mode:'qwen',invoke:async(messages,options)=>{
  const start=performance.now()
  const result=await complete(messages,options)
  calls.push({messages,result,ms:Math.round(performance.now()-start)})
  return result
}}
const encoder=await openEncoder()
try {
  const site=await startTeam(file,engine,{tenant:'north',encode:encoder.encode,assets:await assets('north')})
  try {
    const ending=Promise.race([once(process,'message'),once(process,'disconnect')])
    process.send({origin:site.origin,codes:[...site.codes]})
    site.codes.clear()
    await ending
  } finally { await site.close() }
} finally { await encoder.close() }
if(process.connected) {
  process.send({calls})
  process.disconnect()
}
