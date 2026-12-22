import type { DatabaseSync } from 'node:sqlite'
import type { taskService } from '../src/tasks.ts'
import { freezeReport } from '../src/editions.ts'
import { original } from '../src/selection.ts'
import { member } from '../src/team.ts'
import { advance,findMinute } from '../src/workflow.ts'
import { latest,VersionConflict } from '../src/wording.ts'
import { consistent } from '../src/correction.ts'
import { InvalidRequest } from '../src/errors.ts'

export type Input={key:string,documents:string[]}
type Environment={
  db:DatabaseSync,submit:ReturnType<typeof taskService>,author:string,reviewer:string
}
type Search={id:string,version:number,locator:string|null}
export type State=Input&{
  task:string,version:number,digest:string,attempts:Search[],
  proof:Search|null,trace:string[],result:'searching'|'review'|'human'
}

export function initial(input:Input):State {
  return {...input,task:'',version:0,digest:'',attempts:[],proof:null,trace:[],result:'searching'}
}

export function route(s:State) {
  if(s.proof) return 'attach'
  if(s.attempts.length>=2 || s.attempts.length>=s.documents.length) return 'handoff'
  return 'search'
}

export function steps(env:Environment) {
  const {db,author,reviewer,submit}=env
  function check(s:State) {
    const current=latest(db,author,s.task)
    if(s.version!==current.item.version || s.digest!==current.digest || !consistent(db,current.item))
      throw new VersionConflict()
    return current
  }
  async function generate(s:State) {
    const report=await submit(author,s.key,{project:'PAY',documents:['KEEP']})
    const frozen=freezeReport(db,author,report.id,{note:'本期事件、工单与所选资料。'})
    const base={version:frozen.item.version,digest:frozen.digest}
    advance(db,author,report.id,{...base,id:'open',action:'submit'})
    advance(db,reviewer,report.id,{...base,id:'back',action:'return',reason:'缺少会议纪要中的交付约定'})
    return {...s,...base,task:report.id,trace:[...s.trace,'generate']}
  }
  function verify(s:State) {
    check(s)
    return {...s,trace:[...s.trace,'verify']}
  }
  function search(s:State) {
    check(s)
    if(route(s)!=='search') throw new InvalidRequest('本次没有可继续的检索')
    const id=s.documents[s.attempts.length]
    // 按指定顺序读取一份获准材料。只有会议纪要的约定原句可以补入。
    let found:Search
    if(id==='MIN') {
      const {ref}=findMinute(db,author,id)
      found={id,version:ref.version,locator:ref.locator}
    } else {
      const file=original(db,member(db,author,'PAY'),id)
      found={id,version:file.version,locator:null}
    }
    return {...s,attempts:[...s.attempts,found],proof:id==='MIN'?found:null,trace:[...s.trace,'search']}
  }
  function attach(s:State):State {
    check(s)
    if(s.proof?.id!=='MIN') throw new InvalidRequest('缺少来源')
    const result=advance(db,author,s.task,{
      version:s.version,digest:s.digest,id:'proof',action:'supply',document:'MIN'
    })
    return {...s,version:result.version,digest:result.digest,result:'review',trace:[...s.trace,'attach']}
  }
  function handoff(s:State):State {
    check(s)
    return {...s,result:'human',trace:[...s.trace,'handoff']}
  }
  return {generate,verify,search,attach,handoff}
}

export async function hand(input:Input,h:ReturnType<typeof steps>) {
  let state=await h.generate(initial(input))
  while(true) {
    state=h.verify(state)
    const next=route(state)
    if(next!=='search') return h[next](state)
    state=h.search(state)
  }
}
