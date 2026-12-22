import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import type { DatabaseSync } from 'node:sqlite'
import type { Engine } from './application.ts'
import { insertEdition,openEdition,preview,type Edition } from './editions.ts'
import { transaction } from './snapshot.ts'
import { InvalidRequest } from './errors.ts'
import { MissingTask } from './team.ts'

export class VersionConflict extends Error {}

export function initChanges(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS wording(
    id TEXT PRIMARY KEY,task TEXT NOT NULL,base INTEGER NOT NULL,digest TEXT NOT NULL,
    suggested TEXT NOT NULL,FOREIGN KEY(task,base) REFERENCES editions(task,version)
  ) STRICT`)
}

// 兼容早期冻结稿，把四个固定栏目和独立的说明字段映射到稳定标识。
const names=new Map([['摘要','summary'],['风险','risk'],['已完成','completed'],['下周计划','plan']])
export function blocks(item:Edition) {
  const map=new Map<string,unknown>()
  for(const section of item.sections) {
    const key=section.key??names.get(section.title)
    if(!key || ![...names.values()].includes(key) || map.has(key)) throw Error('区块不明或重复')
    map.set(key,section)
  }
  if(map.size!==4) throw Error('缺少固定区块')
  map.set('sources',item.note)
  return map
}

export function differences(before:Edition,after:Edition) {
  const other=blocks(after)
  return [...blocks(before)].filter(([k,v])=>!isDeepStrictEqual(v,other.get(k))).map(([k])=>k)
}

export function latest(db:DatabaseSync,token:string,task:string) {
  const version=db.prepare('SELECT max(version) n FROM editions WHERE task=?').get(task)?.n
  if(typeof version!=='number') throw new MissingTask()
  return openEdition(db,token,task,version)
}

export function wordingMessages(note:string) {
  return [
    {role:'system' as const,content:'只润色来源说明，换一种简短自然的中文说法。保留全部资料类别，不添加事实、数字或结论。只写一句话，不加标题。'},
    {role:'user' as const,content:note}
  ]
}

export function rewrite(before:Edition,text:string):Edition {
  const note=text.trim()
  if(!note || note.length>100 || /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(note) ||
    !isDeepStrictEqual(note.match(/\d+/g),before.note.match(/\d+/g)) ||
    ['事件','工单','资料'].some(word=>before.note.includes(word)&&!note.includes(word)))
    throw new InvalidRequest('措辞缺失或引入额外信息，请保留原文')
  const result={...before,version:before.version+1,note}
  if(!isDeepStrictEqual(differences(before,result),['sources']) ||
    !isDeepStrictEqual(preview(before).references,preview(result).references))
    throw new InvalidRequest('没有得到仅改说明的新措辞')
  return result
}

export async function propose(db:DatabaseSync,token:string,task:string,input:unknown,engine:Engine) {
  const before=latest(db,token,task)
  if(!input || typeof input!=='object' || Object.keys(input).sort().join()!=='block,digest' ||
    !('block' in input) || input.block!=='sources' || !('digest' in input))
    throw new InvalidRequest('仅可调整来源说明')
  if(input.digest!==before.digest) throw new VersionConflict()
  const raw=await engine.invoke(wordingMessages(before.item.note),{maxTokens:96})
  return transaction(db,()=>{
    if(latest(db,token,task).digest!==before.digest) throw new VersionConflict()
    const result=rewrite(before.item,raw.content)
    const id=randomUUID()
    db.prepare('INSERT INTO wording VALUES(?,?,?,?,?)')
      .run(id,task,before.item.version,before.digest,result.note)
    return {id,prior:before.item.note,suggested:result.note,changed:differences(before.item,result)}
  })
}

export function accept(db:DatabaseSync,token:string,task:string,input:unknown) {
  return transaction(db,()=>{
    if(!input || typeof input!=='object' || Object.keys(input).sort().join()!=='confirm,id' ||
      !('confirm' in input) || input.confirm!==true || !('id' in input) || typeof input.id!=='string')
      throw new InvalidRequest('请确认措辞')
    const current=latest(db,token,task)
    const proposal=db.prepare('SELECT * FROM wording WHERE task=? AND id=?').get(task,input.id)
    if(!proposal) throw new MissingTask()
    if(proposal.digest!==current.digest || proposal.base!==current.item.version) throw new VersionConflict()
    const next=rewrite(current.item,String(proposal.suggested))
    insertEdition(db,next)
    return openEdition(db,token,task,next.version)
  })
}
