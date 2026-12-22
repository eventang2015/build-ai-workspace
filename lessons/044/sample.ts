import type { DatabaseSync } from 'node:sqlite'
import { type Batch, type Evidence, permission, freeze, initEvidence } from '../../src/snapshot.ts'
import { week } from '../../src/weekly.ts'
import { ticketStore } from '../../src/tools.ts'
import rows from '../043/events.json' with {type:'json'}
import previous from './previous.json' with {type:'json'}
import paragraphs from '../027/passages.json' with {type:'json'}
import data from '../042/dictionary.json' with {type:'json'}

export const author={project:'PAY',user:'林'}
export const current:Batch={
  period:week,metric:'首次完成-v1',zone:'Asia/Shanghai',through:week.end,complete:true,expected:16,
  sha256:'c1465afc2f0b22353a0eb1c1ac3c389368033027fbbfcd73f258717b9149f7b1',rows
}
export const prior:Batch={
  period:{project:'PAY',start:'2026-12-07T00:00:00+08:00',end:week.start,asOf:'2026-12-14T09:00:00+08:00'},
  metric:'首次完成-v1',zone:'Asia/Shanghai',through:week.start,complete:true,expected:9,
  sha256:'1a3816171e24837addde4b7674aa31c0349cbcb3e8db885af552065451ab803e',rows:previous
}
const d=ticketStore().getTicket('PAY-103')!
const event=data.evidence.find(e=>e.id==='T17-E1')!
export const items:Evidence[]=[
  {id:'NOW',version:1,body:current},
  {id:d.source,version:d.version,body:[d.id,d.status,d.note].join(' ')},
  {id:'MIN',version:1,body:paragraphs.find(p=>p.id==='M1')!.text},
  {id:event.id,version:1,body:event.text}
]
export const extra:Evidence={id:'PREV',version:1,body:prior}

export function seed(db:DatabaseSync) {
  initEvidence(db)
  for(const r of items) permission(db,author,r.id,r.version,true)
  freeze(db,author,items)
}
