import { DatabaseSync } from 'node:sqlite'
import { author,seed } from '../044/sample.ts'
import { openSnapshot } from '../../src/snapshot.ts'
import { weeklyFacts } from '../../src/editions.ts'
import type { Packet } from '../../src/risk-case.ts'

export function samples() {
  const db=new DatabaseSync(':memory:')
  try {
    seed(db)
    const {current,sources}=openSnapshot(db,author,'C51')
    const {period,count}=current
    const facts=sources.slice(1).map(s=>{
      if(typeof s.body!=='string') throw Error('缺少风险原文')
      return {text:s.body,ref:{id:s.id,version:s.version,locator:s.id==='MIN'?'纪要 M1':
        s.id==='D'?'工单记录':'联调记录'}}
    })
    // 用封面注明风险材料的观察区间。它不是某条事件的发生时间。
    const complete:Packet={risk:{period:{...period},facts},
      numbers:{period:{...period},count,source:weeklyFacts(current,sources[0]).summary}}
    const missing=structuredClone(complete)
    missing.risk.facts=missing.risk.facts.filter(f=>f.ref.id!=='MIN')
    const conflict=structuredClone(complete)
    conflict.risk.period.asOf='2026-12-21T08:00:00+08:00'
    return {complete,missing,conflict}
  } finally {db.close()}
}
