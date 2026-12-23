import type { DatabaseSync } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { member } from './team.ts'
import { businessFacts,openSnapshot,transaction } from './snapshot.ts'
import { weeklyFacts,insertEdition,openEdition,type Edition } from './editions.ts'
import { blocks,differences,latest,VersionConflict } from './wording.ts'
import { InvalidRequest } from './errors.ts'

function expected(db:DatabaseSync,item:Edition) {
  const scope={user:item.author,project:item.project}
  const snapshot=item.snapshot==='C51'?businessFacts(db,scope):openSnapshot(db,scope,item.snapshot)
  return weeklyFacts(snapshot.current,snapshot.sources[0])
}

export function comparisonFact(db:DatabaseSync,item:Edition) {
  const view=openSnapshot(db,{user:item.author,project:item.project},'C52')
  const {current,previous,change}=view
  if(view.parent!=='C51'||!previous||change===undefined) throw new InvalidRequest('缺少可比的上期')
  const prev=view.sources[4]
  if(prev.id!=='PREV'||prev.version!==1) throw new InvalidRequest('上期来源不符')
  const delta=change===0?'持平':(change>0?'增加 ':'减少 ')+Math.abs(change)+' 项'
  return {text:'本期 '+current.count+' 项，上期 '+previous.count+' 项，'+delta+'。',
    ref:{id:prev.id,version:prev.version,locator:'C52 · '+previous.definition+' · '+
      previous.included.map(r=>r.task+'/'+r.event).join('、')}}
}

export function consistent(db:DatabaseSync,item:Edition) {
  const pair=expected(db,item)
  const group=blocks(item)
  for(const k of ['summary','completed'] as const) {
    const section=group.get(k)
    if(!section || typeof section!=='object' || !('facts' in section)) return false
    if(k==='completed'&&item.snapshot==='C52') {
      if(!isDeepStrictEqual(section.facts,[pair.completed,comparisonFact(db,item)])) return false
      continue
    }
    if(isDeepStrictEqual(section.facts,[pair[k]])) continue
    // 兼容 050 至 053 的第三段，旧版只列任务，仍须严格相等并核对事件定位。
    if(k==='completed' && item.snapshot==='C51' && isDeepStrictEqual(section.facts,[
      {...pair.completed,text:pair.completed.text.replace(/^共\d+项，/,'')}
    ])) continue
    return false
  }
  return true
}

export function impact(db:DatabaseSync,token:string,task:string) {
  const before=latest(db,token,task)
  if(before.item.snapshot!=='C51' || !consistent(db,before.item)) throw new VersionConflict()
  const scope=member(db,token,before.item.project)
  const corrected=openSnapshot(db,scope,'C51-R1')
  if(corrected.parent!==before.item.snapshot || corrected.previous) throw new InvalidRequest('补录范围不符')
  const pair=weeklyFacts(corrected.current,corrected.sources[0])
  const affected=before.item.sections.filter(section=>section.facts.some(f=>f.ref.id==='NOW'))
  const source=blocks(before.item)
  const next=structuredClone(before.item)
  next.version++
  next.snapshot=corrected.id
  const target=blocks(next)
  for(const k of ['summary','completed'] as const) {
    if(!affected.some(s=>s===source.get(k))) throw new InvalidRequest('依据依赖不完整')
    const section=next.sections.find(s=>s===target.get(k))!
    section.facts=[pair[k]]
  }
  const changed=differences(before.item,next)
  if(affected.length!==2 || !isDeepStrictEqual(changed,['summary','completed']) || !consistent(db,next))
    throw new InvalidRequest('更正影响范围不符')
  return {base:before.digest,request:'completed',changed,next}
}

export function applyCorrection(db:DatabaseSync,token:string,task:string,base:string,confirmed:string[]) {
  return transaction(db,()=>{
    const plan=impact(db,token,task)
    if(plan.base!==base) throw new VersionConflict()
    if(!isDeepStrictEqual(plan.changed,confirmed)) throw new InvalidRequest('需同时确认摘要和明细')
    insertEdition(db,plan.next)
    return openEdition(db,token,task,plan.next.version)
  })
}
