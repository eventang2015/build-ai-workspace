import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { initInbox, register } from '../../src/coverage.ts'
import { permission } from '../../src/snapshot.ts'
import { seed, author } from '../044/sample.ts'
import sources from '../028/sources.json' with {type:'json'}

export function scene() {
  const db=new DatabaseSync(':memory:')
  try {
    loadInbox(db)
    return db
  } catch(error) { db.close();throw error }
}

export function loadInbox(db:DatabaseSync) {
  seed(db)
  initInbox(db)
  for(const src of sources.filter(r=>r.project==='PAY')) {
    register(db,src,readFileSync(new URL('../028/samples/'+src.file,import.meta.url)))
    if(src.id!=='MIN') permission(db,author,src.id,src.version,true)
  }
  const add=(id:string,file:string,bytes:Uint8Array,allowed=true)=>{
    register(db,{project:'PAY',id,version:1,file},bytes)
    permission(db,author,id,1,allowed)
  }
  add('KEEP','retention.md',readFileSync(new URL('../035/retention.md',import.meta.url)))
  add('BAD','checklist.md',new Uint8Array([0xc3,0x28]))
  add('HIDDEN','restricted-ledger.md',Buffer.from('隔离校验串 QZ491'),false)
}
