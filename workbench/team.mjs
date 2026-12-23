import { initComparison,investigate,comparison,retract } from '../src/comparison.ts'
import { gateway } from '../src/gateway.ts'
import { traceBook } from './telemetry.mjs'
import { publisher } from './publication.mjs'
import { initFollowups,followup,act } from '../src/followup.ts'
import { tickets } from './ticket-receiver.mjs'
import { changeRule,initSubscriptions,subscription } from '../src/subscriptions.ts'
import { replay } from './friday.mjs'
import { cancelMine } from '../src/reading-failure.ts'
import { initQueue,enqueue,readings } from '../src/reading-queue.ts'
import { initLineage,readArtifact } from '../src/lineage.ts'
import { downloads,initDownloads } from '../src/downloads.ts'
import { initAccess } from '../src/access.ts'
import { showDocument } from '../src/review.ts'
import { localIdentity,configured } from './identity.mjs'
import { initRiskReports,report,reportView } from '../src/risk-report.ts'
import { initStudies,inquiry,plan,execute } from '../src/investigation.ts'
import 'reflect-metadata'
import { Controller, All, Get, Post, Inject, Req, Res, HttpException } from '@nestjs/common'
import { listen } from './http.mjs'
import { openTeam, login, logout, LoginRequired, MissingTask, KeyConflict } from '../src/team.ts'
import { readTask, taskService } from '../src/tasks.ts'
import { member } from '../src/team.ts'
import { openVectors } from '../src/vector.ts'
import { projectView, original, upload, prepareFiles } from '../src/selection.ts'
import { saveOrder } from '../src/preferences.ts'
import { formatSession } from '../src/format.ts'
import { local, InvalidRequest, ReportDenied } from '../src/application.ts'
import { fixed } from '../lessons/046/sample.mjs'
import { withModel } from '../scripts/session.ts'
import { selectModel } from '../scripts/local.ts'

import { initEditions,freezeReport,openEdition } from '../src/editions.ts'
import { exportWord } from './word.mjs'
import { initSharing, teamUpload, inspect, rebuild, deliver, receive } from '../src/sharing.ts'
import { initChanges, propose, accept, latest, VersionConflict } from '../src/wording.ts'
import { approve,recipients } from '../src/approval.ts'
import { thread,anchor,comment,assign,todos,edit,EditConflict } from '../src/review.ts'
import { queue,decide } from '../src/desk-flow.ts'
import { status } from '../src/workflow.ts'
import { readForReview } from '../src/review.ts'
import { transaction } from '../src/snapshot.ts'
import { stream } from './stream.mjs'
import { cancel } from '../src/progress.ts'
const service=Symbol('team')

function bearer(req) {
  const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization??'')?.[1]
  if(!token) throw new LoginRequired()
  return token
}

async function respond(action) {
  try { return await action() }
  catch(error) {
    if(error instanceof InvalidRequest) throw new HttpException(error.message,400)
    if(error instanceof LoginRequired) throw new HttpException('请重新登录或核对账号口令',401)
    if(error instanceof ReportDenied) throw new HttpException('无访问权',403)
    if(error instanceof MissingTask) throw new HttpException('未找到任务',404)
    if(error instanceof EditConflict) throw new HttpException({
      message:'版本冲突，当前 v'+error.version+'，变化区块 '+error.changed.join('、'),
      version:error.version,changed:error.changed
    },409)
    if(error instanceof VersionConflict) throw new HttpException('版本已变化，请重新打开',409)
    if(error instanceof KeyConflict) throw new HttpException('请求键已用于其他参数',409)
    console.error('任务失败',error.message)
    throw new HttpException('任务失败，请检查本机服务与依据',503)
  }
}

class TeamController {
  constructor(team) { this.team=team }
  workspace() {
    if(!this.team.encode) throw new InvalidRequest('请使用工作台入口')
    return this.team.db
  }
  login(req) { return respond(()=>this.team.signIn?this.team.signIn(req):login(this.team.db,req.body)) }
  logout(req) {
    return respond(()=>{
      logout(this.team.db,bearer(req))
      return {closed:true}
    })
  }
  create(req) {
    return respond(()=>{
      if(this.team.encode && !Array.isArray(req.body?.documents)) throw new InvalidRequest('请明确选择资料')
      return this.team.submit(bearer(req),req.headers['idempotency-key'],req.body)
    })
  }
  start(req) {
    return respond(()=>{
      this.workspace()
      return this.team.submit(bearer(req),req.headers['idempotency-key'],req.body,this.team.track)
    })
  }
  events(req,res) {
    return respond(()=>stream(this.workspace(),bearer(req),req,res,this.team.connections))
  }
  cancel(req) {
    return respond(()=>cancel(this.workspace(),bearer(req),req.params.id))
  }
  freeze(req) {
    return respond(()=>freezeReport(this.workspace(),bearer(req),req.params.id,req.body))
  }
  edition(req) {
    return respond(()=>openEdition(this.workspace(),bearer(req),req.params.id,4))
  }
  compare(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      return comparison(this.workspace(),bearer(req),req.params.id,req.body)
    })
  }
  riskReview(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      if(!req.body||Object.keys(req.body).join()!=='base'||typeof req.body.base!=='string')
        throw new InvalidRequest('请指定原稿')
      return investigate(this.workspace(),bearer(req),req.params.id,req.body.base,this.team.engine)
    })
  }
  retract(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      return retract(this.workspace(),bearer(req),req.params.id,req.body)
    })
  }
  word(req,res) {
    return respond(async()=>{
      const token=bearer(req),task=req.params.id
      const policy=this.team.policy
      const version=req.params.version===undefined?4:5
      if(version===5&&(!policy||req.params.version!=='5')) throw new ReportDenied()
      const ticket=policy?.begin(token,task,req.headers['x-download-id'],version)
      const bytes=await exportWord(this.workspace(),token,task,version)
      const write=()=>{
        res.setHeader('Cache-Control','no-store')
        res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.wordprocessingml.document')
        res.setHeader('Content-Disposition','attachment; filename="PAY-v'+version+'.docx"')
        res.send(bytes)
      }
      if(!policy) {write();return}
      if(this.team.beforeSend) await this.team.beforeSend(ticket.request)
      policy.send(token,ticket,write)
    })
  }
  investigation(req) {
    return respond(()=>({study:inquiry(this.workspace(),bearer(req),req.params.id)}))
  }
  investigator(req) {
    const engine=this.team.engine
    if(!engine.route) return engine
    const token=bearer(req),task=req.params.id
    const verify=()=>inquiry(this.workspace(),token,task)
    return {mode:engine.mode,invoke:engine.route(task,'investigation',verify)}
  }
  proposeQuery(req) {
    return respond(()=>plan(this.workspace(),bearer(req),req.params.id,req.body,this.investigator(req)))
  }
  executeQuery(req) {
    if(req.body?.report===true)
      return respond(()=>report(this.workspace(),bearer(req),req.params.id,req.body,this.investigator(req)))
    return respond(()=>execute(this.workspace(),bearer(req),req.params.id,req.body))
  }
  cancelReading(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      if(!req.body||Object.keys(req.body).length) throw new InvalidRequest('取消不接受代办字段')
      return cancelMine(this.workspace(),bearer(req),req.params.id)
    })
  }
  submitReading(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      return enqueue(this.workspace(),bearer(req),req.body)
    })
  }
  readings(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      return readings(this.workspace(),bearer(req))
    })
  }
  artifact(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      return readArtifact(this.workspace(),bearer(req),req.params.id)
    })
  }
  document(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      return showDocument(this.workspace(),bearer(req),req.params.id,Number(req.params.version))
    })
  }
  flows(req) {
    return respond(()=>queue(this.workspace(),bearer(req)))
  }
  flow(req) {
    return respond(()=>reportView(this.workspace(),bearer(req),req.params.id))
  }
  timeline(req) {
    return respond(async()=>{
      if(!this.team.book) throw new ReportDenied()
      const token=bearer(req),task=req.params.id,db=this.workspace()
      readTask(db,token,task)
      const timeline=await this.team.book.read(task)
      readTask(db,token,task)
      return timeline
    })
  }
  decide(req) {
    return respond(()=>{
      const token=bearer(req),task=req.params.id,db=this.workspace()
      const apply=()=>decide(db,token,task,req.body)
      if(!this.team.book||req.body?.action!=='approve') return apply()
      reportView(db,token,task)
      return this.team.book.related(task,'approve',apply)
    })
  }
  standalone(req,getTask,action) {
    return respond(()=>{
      const db=this.workspace(),token=bearer(req)
      return transaction(db,()=>{
        if(status(db,getTask(db,token))) throw new InvalidRequest('请从审核流程处理这份任务')
        return action(db,token)
      })
    })
  }
  thread(req) {
    return respond(()=>thread(this.workspace(),bearer(req),req.params.id,Number(req.params.version)))
  }
  comment(req) {
    return respond(()=>comment(this.workspace(),bearer(req),req.params.id,Number(req.params.version),req.body))
  }
  edit(req) {
    const {id,version}=req.params
    return this.standalone(req,(db,t)=>readForReview(db,t,id,Number(version)).item.task,
      (db,t)=>edit(db,t,id,Number(version),req.body))
  }
  approve(req) {
    return respond(()=>{
      const db=this.workspace(),token=bearer(req)
      const task=anchor(db,token,req.params.id).task
      const apply=()=>transaction(db,()=>{
        if(status(db,task)) throw new InvalidRequest('请从审核流程处理这份任务')
        return approve(db,token,req.params.id,req.body)
      })
      return this.team.book?this.team.book.related(task,'approve',apply):apply()
    })
  }
  anchor(req) {
    return respond(()=>({...anchor(this.workspace(),bearer(req),req.params.id),recipients}))
  }
  assign(req) {
    return respond(()=>assign(this.workspace(),bearer(req),req.params.id,req.body?.user))
  }
  todos(req) {
    return respond(()=>todos(this.workspace(),bearer(req)))
  }
  suggest(req) {
    return respond(()=>propose(this.workspace(),bearer(req),req.params.id,req.body,this.team.engine))
  }
  accept(req) {
    return this.standalone(req,(db,t)=>latest(db,t,req.params.id).item.task,
      (db,t)=>accept(db,t,req.params.id,req.body))
  }
  latest(req) {
    return respond(()=>latest(this.workspace(),bearer(req),req.params.id))
  }
  review(req) {
    return respond(()=>inspect(this.workspace(),bearer(req),req.params.id,Number(req.params.version??4)))
  }
  rebuild(req) {
    return respond(()=>rebuild(this.workspace(),bearer(req),req.params.id,this.team.submit))
  }
  deliver(req) {
    return respond(()=>deliver(this.workspace(),bearer(req),req.params.id,req.body,Number(req.params.version??4)))
  }
  inbox(req) {
    return respond(()=>{
      const db=this.workspace()
      const {user}=member(db,bearer(req),'PAY')
      return db.prepare(`SELECT d.id,d.version FROM deliveries d JOIN inbox i ON d.id=i.delivery
        JOIN delivery_links l ON l.delivery=d.id AND l.revision=1
        WHERE i.user=? ORDER BY d.created DESC`).all(user)
    })
  }
  receive(req) {
    return respond(()=>receive(this.workspace(),bearer(req),req.params.id))
  }
  publishing() {
    if(!this.team.publications) throw new ReportDenied()
    return this.team.publications
  }
  publication(req) {
    return respond(()=>this.publishing().status(bearer(req),req.params.id))
  }
  publish(req) {
    return respond(()=>this.publishing().command(bearer(req),req.params.id,req.body))
  }
  copy(req) {
    return respond(()=>this.publishing().read(bearer(req),req.params.id))
  }
  copyWord(req,res) {
    return respond(()=>this.publishing().word(bearer(req),req.params.id,req.headers['x-download-id'],bytes=>{
      res.setHeader('Cache-Control','no-store')
      res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      res.setHeader('Content-Disposition','attachment; filename="PAY-v4.docx"')
      res.send(bytes)
    }))
  }
  followup(req) {
    return respond(()=>{
      if(!this.team.tickets) throw new ReportDenied()
      const db=this.workspace(),token=bearer(req),task=req.params.id
      if(req.method==='GET') return followup(db,token,task)
      if(req.method!=='POST') throw new InvalidRequest('只接受 GET 或 POST')
      return act(db,token,task,req.body,this.team.tickets.request)
    })
  }
  subscription(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      return subscription(this.workspace(),bearer(req))
    })
  }
  subscribe(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      return changeRule(this.workspace(),bearer(req),req.body)
    })
  }
  friday(req) {
    return respond(()=>{
      if(!this.team.signIn) throw new ReportDenied()
      return replay(this.team,bearer(req),req.body)
    })
  }
  home(req) {
    return respond(()=>projectView(this.workspace(),bearer(req),req.params.project))
  }
  file(req) {
    return respond(()=>original(this.workspace(),member(this.team.db,bearer(req),req.params.project),req.params.id))
  }
  health() {
    return respond(()=>{
      const db=this.workspace()
      db.prepare('SELECT id FROM deliveries LIMIT 1').get()
      return {status:'ok',storage:'sqlite'}
    })
  }
  group(req) {
    return respond(()=>teamUpload(this.workspace(),bearer(req),req.body,this.team.encode))
  }
  upload(req) {
    return respond(()=>upload(this.workspace(),bearer(req),req.body,this.team.encode))
  }
  preference(req) {
    return respond(()=>{
      const db=this.workspace()
      const token=bearer(req)
      const s=member(db,token,req.params.project)
      const {choice,confirm}=req.body
      if(!['total','risk','forget'].includes(choice) || confirm!==true) throw new InvalidRequest('请确认本次变更')
      if(choice==='forget') {
        const session=formatSession(db,s)
        session.requestForget()
        session.decide(true)
      } else saveOrder(db,s,choice,'确认')
      return projectView(db,token,s.project)
    })
  }
  read(req) {
    return respond(()=>{
      const {db,encode}=this.team
      const token=bearer(req)
      const task=readTask(db,token,req.params.id)
      if(encode && task.draft && db.prepare('SELECT 1 FROM editions WHERE task=? AND version=4').get(task.id))
        task.draft.frozen=openEdition(db,token,task.id,4)
      return task
    })
  }
}

Inject(service)(TeamController,undefined,0)
const proto=TeamController.prototype
Res()(proto,'events',1)
Res()(proto,'word',1)
Res()(proto,'copyWord',1)
for(const [name,route] of [['login',Post('login')],['logout',Post('logout')],
  ['investigation',Get('flows/:id/study')],['proposeQuery',Post('flows/:id/plan')],
  ['executeQuery',Post('flows/:id/query')],
  ['cancelReading',Post('readings/:id/cancel')],
  ['submitReading',Post('readings')],['readings',Get('readings')],
  ['artifact',Get('artifacts/:id')],
  ['document',Get('documents/:id/:version')],
  ['flows',Get('flows')],['flow',Get('flows/:id')],['decide',Post('flows/:id')],
  ['thread',Get('threads/:id/:version')],['comment',Post('threads/:id/:version/comments')],
  ['edit',Post('threads/:id/:version/edit')],['anchor',Get('comments/:id')],
  ['approve',Post('comments/:id/approve')],['assign',Post('comments/:id/assign')],['todos',Get('reviews')],
  ['suggest',Post('tasks/:id/wording')],['accept',Post('tasks/:id/accept')],
  ['latest',Get('tasks/:id/latest')],
  ['review',Get(['tasks/:id/v4/audience','threads/:id/:version/audience'])],['rebuild',Post('tasks/:id/v4/rebuild')],
  ['deliver',Post(['tasks/:id/v4/deliver','threads/:id/:version/deliver'])],['inbox',Get('deliveries')],['receive',Get('deliveries/:id')],
  ['freeze',Post('tasks/:id/v4')],['edition',Get('tasks/:id/v4')],['word',Get(['tasks/:id/v4/word','threads/:id/:version/word'])],
  ['start',Post('jobs')],['events',Get('jobs/:id/events')],['cancel',Post('jobs/:id/cancel')],
  ['create',Post('tasks')],['read',Get('tasks/:id')],
  ['timeline',Get('tasks/:id/trace')],
  ['publication',Get('deliveries/:id/publication')],['publish',Post('deliveries/:id/publication')],
  ['copy',Get('copies/:id')],['copyWord',Get('copies/:id/word')],
  ['compare',Post('tasks/:id/comparison')],['riskReview',Post('tasks/:id/risk-review')],
  ['retract',Post('deliveries/:id/retract')],
  ['followup',All('flows/:id/followup')],
  ['subscription',Get('subscription')],['subscribe',Post('subscription')],['friday',Post('subscription/replay')],
  ['home',Get('projects/:project')],['file',Get('projects/:project/files/:id')],
  ['health',Get('health')],['group',Post('files/team')],
  ['upload',Post('files')],['preference',Post('projects/:project/preference')]]) {
  Req()(proto,name,0)
  route(proto,name,Object.getOwnPropertyDescriptor(proto,name))
}
Controller('api')(TeamController)

export async function startTeam(path,engine,options={}) {
  const {encode,assets,tenant}=options
  let receiver,publications,book
  const db=openTeam(path,encode?openVectors:undefined)
  try {
    if(configured(db)&&!tenant) throw Error('本库只允许本地账号登录')
    if(encode) {
      initEditions(db)
      await prepareFiles(db,encode)
      initSharing(db)
      initChanges(db)
      initStudies(db)
      initRiskReports(db)
    }
    if(tenant) {
      initAccess(db)
      initComparison(db)
      initDownloads(db)
      initLineage(db)
      initQueue(db)
      initSubscriptions(db)
      initFollowups(db)
    }
    const policy=tenant?downloads(db):null
    const identity=tenant?await localIdentity(db,tenant):null
    if(tenant) book=traceBook(engine.mode)
    if(book&&engine.mode==='qwen') {
      const send=engine.invoke
      engine={...engine,route:(task,kind,check)=>{
        const demand={
          kind,scope:kind==='weekly'?'team':'restricted',
          policy:options.routing??'adaptive',tokens:4096,attempts:2
        }
        const controls={send,record:event=>book.attempt(task,event)}
        return (options.rollout?options.rollout.route(task,demand,check,controls):
          gateway(demand,check,controls)).invoke
      }}
    }
    const submit=taskService(db,engine,encode,book?.dispatch)
    const connections=new Set()
    const pending=new Set()
    function track(work) {
      pending.add(work)
      work.catch(error=>console.error('异步任务停止',error.message)).finally(()=>pending.delete(work))
    }
    if(tenant) receiver=await tickets(path===':memory:'?path:path+'.tickets.sqlite',options.ticketFaults)
    if(tenant) publications=await publisher(db,path,policy)
    const site=await listen([TeamController],[{provide:service,useValue:{book,publications,tickets:receiver,signIn:identity?.signIn,policy,afterQueued:options.afterQueued,beforeSend:options.beforeSend,db,submit,encode,connections,track,engine}}],assets)
    return {origin:site.origin,db,pending,policy,book,publications,ticketCalls:receiver?.calls,codes:identity?.codes,close:async()=>{
      for(const close of connections) close()
      try { await site.close(); await Promise.allSettled(pending) }
      finally { try {await Promise.all([book?.close(),publications?.close(),receiver?.close()])} finally {db.close()} }
    }}
  } catch(error) {
    try {await Promise.all([book?.close(),publications?.close(),receiver?.close()])} finally {db.close()}
    throw error
  }
}

async function run(engine) {
  const site=await startTeam('.local/team-'+engine.mode+'.sqlite',engine)
  try {
    console.log('教学服务',site.origin,engine.mode,'按 Ctrl+C 停止')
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
}

if(import.meta.main) {
  const args=process.argv.slice(2)
  if(args.length===0) await withModel(selectModel(),()=>run(local))
  else if(args.join(' ')==='--fixed') await run(fixed)
  else throw Error('仅支持 --fixed')
}
