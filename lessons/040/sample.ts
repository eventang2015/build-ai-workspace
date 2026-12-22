import { readFileSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import { importSamples, openLibrary, parseSource, saveSources, team } from '../../src/library.ts'
import { buildChunks } from '../../src/chunks.ts'
import { localReader, type ReadTool } from '../../src/tools.ts'
import { initPreferences } from '../../src/preferences.ts'
import { formatSession } from '../../src/format.ts'
import sources from '../028/sources.json' with {type:'json'}
import fixture from './inputs.json' with {type:'json'}

export const lin={user:'林',project:'PAY'}
export const chen={user:'陈',project:'PAY'}
export const request={scope:lin,task:'为交接生成 PAY 本周周报',history:fixture.history}
const base=localReader()
export const read:ReadTool=async action=>{
  const value=await base(action)
  if (!value || Array.isArray(value) || value.id!==fixture.update.id) return value
  if (value.source!==fixture.update.source || value.version>=fixture.update.version) throw Error('更新与基础工单不符')
  return {...value,...fixture.update}
}

export async function scene() {
  const db=initPreferences(openLibrary(':memory:'))
  try {
    await importSamples(db,sources)
    buildChunks(db,team,'line')
    for (const [scope,value] of [[lin,'摘要'],[chen,'明细'],[{...lin,project:'OPS'},'明细']] as const) {
      const s=formatSession(db,scope)
      s.offer('以后只写'+value,JSON.stringify({term:'长期',value}))
      s.decide(true)
    }
    return db
  } catch(e) {db.close();throw e}
}

export async function addConflict(db:DatabaseSync) {
  const file='joint.md'
  const record=await parseSource({...team,id:'JOINT',version:1,file},readFileSync(new URL(file,import.meta.url)))
  saveSources(db,[record])
  buildChunks(db,team,'line')
}
