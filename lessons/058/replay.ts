import { openTeam,login } from '../../src/team.ts'
import { openVectors } from '../../src/vector.ts'
import { advance,status,type Event,type Flow } from '../../src/workflow.ts'
import { inspect } from '../../src/sharing.ts'
import { latest } from '../../src/wording.ts'
import assert from 'node:assert/strict'

if(process.argv.length!==3) throw Error('请运行本课的 check.mjs')
const db=openTeam(process.argv[2],openVectors)
try {
  const a=login(db,{handle:'author'}).token
  const b=login(db,{handle:'member'}).token
  const rows=db.prepare('SELECT task FROM review_flow ORDER BY rowid').all()
  const results=rows.map(row=>{
    const task=String(row.task)
    const snapshot=()=>['editions','approvals','review_event','comments','assignments']
      .map(name=>db.prepare('SELECT count(*) n FROM '+name).get()?.n)
    const before=snapshot()
    const events=db.prepare('SELECT actor,request,result FROM review_event WHERE task=? ORDER BY rowid').all(task)
    const trace=['generated']
    for(const e of events) {
      const outcome=advance(db,e.actor==='林'?a:b,task,JSON.parse(String(e.request)) as Event)
      assert.deepEqual(outcome,JSON.parse(String(e.result)) as Flow)
      trace.push(outcome.stage)
    }
    const current=status(db,task)!
    assert.equal(current.stage,trace.at(-1))
    assert.deepEqual(snapshot(),before)
    const {item,view}=latest(db,a,task)
    assert.equal(item.version,current.version)
    assert.equal(inspect(db,a,task,current.version).approval,current.approval)
    const risk=view.blocks.find(s=>s.title==='风险')!
    assert.match(risk.lines.join(),/延期原因未核实/)
    if(item.version===5) assert.match(risk.lines.join(),/测试组须在12月22日前/)
    const count=(name:string)=>db.prepare('SELECT count(*) n FROM '+name+' WHERE task=?').get(task)?.n
    return {task,trace,versions:count('editions'),approvals:count('approvals'),risk:risk.lines}
  })
  console.log(JSON.stringify({pid:process.pid,results}))
} finally {db.close()}
