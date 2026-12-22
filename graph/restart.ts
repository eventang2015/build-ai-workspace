import '../framework/offline.ts'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { MemorySaver } from '@langchain/langgraph'
import { openTeam,login } from '../src/team.ts'
import { InvalidRequest,ReportDenied } from '../src/errors.ts'
import { VersionConflict } from '../src/wording.ts'
import { status } from '../src/workflow.ts'
import { identify,key,waiting } from './wait.ts'
import { SQLiteSaver } from './sqlite.ts'

const [dir,mode,step]=process.argv.slice(2)
if(!dir || !['memory','sqlite'].includes(mode) || !['begin','resume'].includes(step) ||
   !existsSync(join(dir,'desk.sqlite'))) throw Error('请运行 graph/checkpoint.mjs')
const db=openTeam(join(dir,'desk.sqlite'))
const file=mode==='sqlite'?new DatabaseSync(join(dir,'threads.sqlite')):null
try {
  // 新进程重新登录。两个任务共享业务库，各自有独立的图线程。
  const member=login(db,{handle:'member'}).token
  const other=login(db,{handle:'ops-reviewer'}).token
  const tasks=[0,1].map(n=>String(db.prepare('SELECT id FROM tasks_weekly WHERE request_key=?')
    .get(mode+'-'+n)?.id))
  assert.throws(()=>identify(db,other,'OPS',tasks[0]),ReportDenied)
  assert.throws(()=>identify(db,other,'PAY',tasks[0]),ReportDenied)
  const memory=new MemorySaver()
  const ids:string[]=[]
  const gates=tasks.map(task=>{
    const work=identify(db,member,'PAY',task)
    const id=key(work)
    ids.push(id)
    return waiting(db,member,work,file?new SQLiteSaver(file,id):memory)
  })
  assert.notEqual(ids[0],ids[1])
  if(step==='begin') await Promise.all(gates.map(g=>g.begin()))
  const ready=await Promise.all(gates.map(g=>g.pending()))
  const durable=mode==='sqlite'
  assert.deepEqual(ready,[step==='begin'||durable,step==='begin'||durable])
  let approved:string|null=null
  if(step==='resume') {
    if(durable) {
      approved=await gates[0].resume(true)
      assert.ok(approved)
      // 已提交，迟到的恢复请求不能再次进入节点。
      await assert.rejects(gates[0].resume(true),VersionConflict)
      await assert.rejects(gates[0].resume(true),VersionConflict)
      assert.equal(db.prepare('SELECT count(*) n FROM approvals WHERE task=?').get(tasks[0])?.n,1)
      assert.equal(await gates[1].pending(),true)
    } else {
      await assert.rejects(gates[0].resume(true),InvalidRequest)
    }
  }
  const business=tasks.map(task=>status(db,task)!)
  assert.equal(business[0].approval,approved)
  assert.equal(business[0].stage,approved?'approved':'resubmitted')
  assert.equal(business[1].stage,'resubmitted')
  assert.equal(business[1].approval,null)
  const sizes=file?.prepare('SELECT id,revision,length(payload) bytes FROM graph_threads ORDER BY id').all()
  if(file) assert.equal(sizes?.length,2)
  console.log(JSON.stringify({pid:process.pid,mode,step,ids,ready,approved,business,sizes,otherProject:'denied'}))
} finally {db.close();file?.close()}
