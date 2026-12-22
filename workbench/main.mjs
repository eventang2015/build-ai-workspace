import { parseArgs } from 'node:util'
import { createReports, local } from '../src/application.ts'
import { selectModel } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { author } from '../lessons/044/sample.ts'
import { setup, fixed } from '../lessons/046/sample.mjs'
import { serve } from './api.mjs'

export function cli(generate,args) {
  const {values}=parseArgs({args,options:{
    project:{type:'string',default:'PAY'},first:{type:'string'}
  }})
  return generate(values)
}

export async function run(engine,api,args) {
  const db=setup()
  try {
    const generate=createReports(db,engine).bind(null,author)
    if(!api) {
      console.log(JSON.stringify(await cli(generate,args),null,2))
      return
    }
    if(args.length) throw Error('服务模式请用请求正文传参')
    const site=await serve(generate)
    try {
      console.log('本机服务',site.origin,engine.mode,'按 Ctrl+C 停止')
      await new Promise(resolve=>{
        const stop=()=>{
          process.off('SIGINT',stop)
          process.off('SIGTERM',stop)
          resolve()
        }
        process.once('SIGINT',stop)
        process.once('SIGTERM',stop)
      })
    } finally { await site.close() }
  } finally { db.close() }
}

if(import.meta.main) {
  const args=process.argv.slice(2)
  const fixedMode=args.includes('--fixed')
  const api=args.includes('--api')
  const rest=args.filter(a=>!['--api','--fixed'].includes(a))
  try {
    if(fixedMode) await run(fixed,api,rest)
    else await withModel(selectModel(),()=>run(local,api,rest))
  } catch(error) {
    console.error('未生成周报',error.message)
    process.exitCode=1
  }
}
