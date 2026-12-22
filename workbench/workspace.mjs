import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { openEncoder } from '../encoder/runtime.mjs'
import { local } from '../src/application.ts'
import { withModel } from '../scripts/session.ts'
import { selectModel } from '../scripts/local.ts'
import { startTeam } from './team.mjs'

export async function assets() {
  const file=name=>new URL('./client/'+name,import.meta.url)
  const {outputFiles}=await build({
    entryPoints:[fileURLToPath(file('app.jsx'))],bundle:true,minify:true,write:false,
    jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}
  })
  return new Map([
    ['/',{mime:'html',bytes:readFileSync(file('index.html'))}],
    ['/app.js',{mime:'js',bytes:Buffer.from(outputFiles[0].contents)}],
    ['/style.css',{mime:'css',bytes:readFileSync(file('style.css'))}]
  ])
}

export async function workspace(path,engine=local) {
  const files=await assets()
  const encoder=await openEncoder()
  try {
    const site=await startTeam(path,engine,{encode:encoder.encode,assets:files})
    return {...site,close:async()=>{
      try { await site.close() } finally { await encoder.close() }
    }}
  } catch(error) { await encoder.close();throw error }
}

if(import.meta.main) {
  await withModel(selectModel(),async()=>{
    const site=await workspace('.local/workspace.sqlite')
    try {
      console.log('浏览器打开',site.origin,'按 Ctrl+C 停止')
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
  })
}
