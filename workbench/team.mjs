import 'reflect-metadata'
import { Controller, Get, Post, Inject, Req, HttpException } from '@nestjs/common'
import { listen } from './http.mjs'
import { openTeam, login, logout, LoginRequired, MissingTask, KeyConflict } from '../src/team.ts'
import { readTask, taskService } from '../src/tasks.ts'
import { local, InvalidRequest, ReportDenied } from '../src/application.ts'
import { fixed } from '../lessons/046/sample.mjs'
import { withModel } from '../scripts/session.ts'
import { selectModel } from '../scripts/local.ts'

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
    if(error instanceof LoginRequired) throw new HttpException('请重新选择教学身份',401)
    if(error instanceof ReportDenied) throw new HttpException('无访问权',403)
    if(error instanceof MissingTask) throw new HttpException('未找到任务',404)
    if(error instanceof KeyConflict) throw new HttpException('请求键已用于其他参数',409)
    console.error('任务失败',error.message)
    throw new HttpException('任务失败，请检查本机服务与依据',503)
  }
}

class TeamController {
  constructor(team) { this.team=team }
  login(req) { return respond(()=>login(this.team.db,req.body)) }
  logout(req) {
    return respond(()=>{
      logout(this.team.db,bearer(req))
      return {closed:true}
    })
  }
  create(req) {
    return respond(()=>this.team.submit(bearer(req),req.headers['idempotency-key'],req.body))
  }
  read(req) {
    return respond(()=>readTask(this.team.db,bearer(req),req.params.id))
  }
}

Inject(service)(TeamController,undefined,0)
const proto=TeamController.prototype
for(const [name,route] of [['login',Post('login')],['logout',Post('logout')],
  ['create',Post('tasks')],['read',Get('tasks/:id')]]) {
  Req()(proto,name,0)
  route(proto,name,Object.getOwnPropertyDescriptor(proto,name))
}
Controller('api')(TeamController)

export async function startTeam(path,engine) {
  const db=openTeam(path)
  try {
    const submit=taskService(db,engine)
    const site=await listen([TeamController],[{provide:service,useValue:{db,submit}}])
    return {origin:site.origin,db,close:async()=>{try {await site.close()} finally {db.close()}}}
  } catch(error) {db.close();throw error}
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
