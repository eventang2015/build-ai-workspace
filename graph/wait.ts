import '../framework/offline.ts'
import { Annotation,Command,END,interrupt,START,StateGraph,type MemorySaver } from '@langchain/langgraph'
import type { DatabaseSync } from 'node:sqlite'
import { member } from '../src/team.ts'
import { ReportDenied,InvalidRequest } from '../src/errors.ts'
import { readForReview,reviewer } from '../src/review.ts'
import { advance,status } from '../src/workflow.ts'
import { currentVersion,recipients } from '../src/approval.ts'
import { VersionConflict } from '../src/wording.ts'

type Pointer={project:string,task:string,version:number,digest:string,revision:number}
const Schema=Annotation.Root({work:Annotation<Pointer>(),approval:Annotation<string|null>()})

export function identify(db:DatabaseSync,token:string,project:string,task:string) {
  if(project!=='PAY') throw new ReportDenied()
  const {user}=member(db,token,project)
  const revision=reviewer(db,user)
  const flow=status(db,task)
  if(!flow || !['pending','resubmitted'].includes(flow.stage) || currentVersion(db,task)!==flow.version)
    throw new VersionConflict()
  const {item,digest}=readForReview(db,token,task,flow.version)
  if(item.author===user || flow.digest!==digest || !db.prepare(
    'SELECT 1 FROM assignments WHERE comment=? AND assignee=? AND revision=? AND id=?'
  ).get(flow.comment,user,revision,flow.assignment)) throw new ReportDenied()
  return {project,task,version:flow.version,digest,revision}
}

export function key(work:Pointer) {
  return [work.project,work.task,work.version,work.revision].join('/')
}

export function waiting(db:DatabaseSync,token:string,work:Pointer,saver:MemorySaver) {
  function check(saved:Pointer) {
    const actual=identify(db,token,work.project,work.task)
    if(key(actual)!==key(work)||key(actual)!==key(saved)||
       actual.digest!==work.digest||actual.digest!==saved.digest) throw new VersionConflict()
  }
  check(work)
  const config={configurable:{thread_id:key(work)}}
  const app=new StateGraph(Schema)
    .addNode('ask',({work:saved})=>{
      check(saved)
      const answer=interrupt({task:saved.task,version:saved.version,digest:saved.digest,recipients})
      check(saved)
      if(answer!==true) throw new InvalidRequest('需要明确同意')
      const decision=advance(db,token,saved.task,{
        id:'human-'+saved.version,action:'approve',version:saved.version,digest:saved.digest,confirm:true,recipients
      })
      return {approval:decision.approval}
    })
    .addEdge(START,'ask')
    .addEdge('ask',END)
    .compile({checkpointer:saver})
  async function pending() {
    check(work)
    const view=await app.getState(config)
    return view.next.includes('ask') && view.tasks.some(task=>task.interrupts.length>0)
  }
  async function begin() {
    check(work)
    if(await saver.getTuple(config)) throw new InvalidRequest('已有运行记录')
    await app.invoke({work,approval:null},config)
    if(!await pending()) throw Error('没有到达人工等待点')
  }
  async function resume(confirm:boolean) {
    if(confirm!==true) throw new InvalidRequest('需要明确同意')
    if(!await pending()) throw new InvalidRequest('没有待恢复的检查点')
    const result=await app.invoke(new Command({resume:confirm}),config)
    return result.approval
  }
  return {begin,pending,resume}
}
