import { launchRelay } from './relay-start.mjs'
import { startWorkers } from './workers.mjs'
import { tenants } from './identity.mjs'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { openEncoder } from '../encoder/runtime.mjs'
import { local } from '../src/application.ts'
import { withModel } from '../scripts/session.ts'
import { selectModel } from '../scripts/local.ts'
import { startTeam } from './team.mjs'

export async function assets(tenant) {
  const file=name=>new URL('./client/'+name,import.meta.url)
  const {outputFiles}=await build({
    entryPoints:[fileURLToPath(file('app.jsx'))],bundle:true,minify:true,write:false,
    jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}
  })
  return new Map([
    ['/',{mime:'html',bytes:readFileSync(file('index.html'),'utf8').replace('<html ',tenant?'<html data-tenant="'+tenants[tenant]+'" ':'<html ')}],
    ['/app.js',{mime:'js',bytes:Buffer.from(outputFiles[0].contents)}],
    ['/style.css',{mime:'css',bytes:readFileSync(file('style.css'))}]
  ])
}

export async function workspace(path,engine=local,tenant) {
  if(tenant&&!Object.hasOwn(tenants,tenant)) throw Error('未配置企业')
  const files=await assets(tenant)
  const encoder=await openEncoder()
  try {
    const site=await startTeam(path,engine,{encode:encoder.encode,assets:files,tenant})
    return {...site,close:async()=>{
      try { await site.close() } finally { await encoder.close() }
    }}
  } catch(error) { await encoder.close();throw error }
}

// 两个独立的 Nest 应用，共用本机只读的编码器和同一个推理进程。
export async function organizations(files,engine=local,encoderFactory=openEncoder,dispatch=false) {
  const encoder=await encoderFactory()
  const sites={},pools=[]
  async function close() {
    try {await Promise.all(pools.map(pool=>pool.close()))}
    finally {
      try {await Promise.all(Object.values(sites).map(site=>site.close()))}
      finally {await encoder.close()}
    }
  }
  try {
    for(const tenant of Object.keys(tenants)) {
      if(!files[tenant]||files.north===files.south) throw Error('请为每个企业指定独立库')
      sites[tenant]=await startTeam(files[tenant],engine,{
        encode:encoder.encode,assets:await assets(tenant),tenant
      })
    }
    if(dispatch) for(const tenant of Object.keys(tenants)) {
      pools.push(await startWorkers(files[tenant]))
      pools.push(launchRelay(files[tenant],files[tenant]+'.notifications.sqlite'))
    }
    return {sites,close}
  } catch(e) {await close();throw e}
}

if(import.meta.main) {
  if(!process.stdout.isTTY) throw Error('口令仅在本机交互终端显示，请勿重定向')
  await withModel(selectModel(),async()=>{
    const group=await organizations({north:'.local/north.sqlite',south:'.local/south.sqlite'},local,openEncoder,true)
    try {
      console.log('本机虚构企业，每次启动轮换临时口令。请勿录屏或转发。按 Ctrl+C 退出')
      for(const [tenant,site] of Object.entries(group.sites)) {
        console.log(tenants[tenant],site.origin)
        for(const [handle,code] of site.codes) console.log(handle,code)
        site.codes.clear()
      }
      await new Promise(resolve=>{
        const stop=()=>{
          process.off('SIGINT',stop)
          process.off('SIGTERM',stop)
          resolve()
        }
        process.once('SIGINT',stop)
        process.once('SIGTERM',stop)
      })
    } finally { await group.close() }
  })
}
