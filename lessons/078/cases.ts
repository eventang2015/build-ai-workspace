import { join } from 'node:path'
import assert from 'node:assert/strict'
import { issues,type Trial } from './launch.ts'
import { collect,paged,type Boundary } from '../../src/paged.ts'
import { serveReader } from '../../src/business.ts'
import { connectTickets } from '../../src/mcp.ts'
import { demoSession,dispatch,ticketStore,type Action } from '../../src/tools.ts'
import { count } from '../../src/report.ts'

export async function compare(dir:string) {
  const result:{trial:string,log:Boundary,done:number|null}[]=[]
  async function exercise(trial:Trial,problem:string|null) {
    const service=await issues(join(dir,trial+'.sqlite'),trial)
    try {
      async function scan(name:string,expected:string|null) {
        const sample=await collect(service.source)
        const {log,rows}=sample
        assert.equal(log.problem,expected)
        assert.doesNotMatch(JSON.stringify(sample),/KITE|PAY-909|restricted/)
        if(!expected) {
          assert.ok(rows)
          const ids=['PAY-101','PAY-102','PAY-103']
          if(name==='later') ids.push('PAY-104')
          assert.deepEqual(log.expected,ids)
          assert.deepEqual(rows.map(r=>r.id),ids)
          assert.equal(count(rows).done,name==='later'?3:2)
          assert.equal(log.duplicates,name==='later'?2:1)
        } else assert.equal(rows,null)
        result.push({trial:name,log,done:rows?count(rows).done:null})
      }
      await scan(trial,problem)
      if(trial==='timeout') await scan('retry',null)
      if(trial==='append') await scan('later',null)
      if(trial==='normal') {
        const invalid=await collect({...service.source,key:'invalid'})
        assert.equal(invalid.log.problem,'HTTP 403')
        assert.equal(invalid.rows,null)
        assert.deepEqual(invalid.log.expected,[])
        result.push({trial:'denied',log:invalid.log,done:null})
      }
    } finally {await service.close()}
  }
  await exercise('normal',null)
  await exercise('append',null)
  await exercise('drift','水位变化')
  await exercise('gap','缺少工单')
  await exercise('conflict','同号内容冲突')
  await exercise('unknown','状态未映射')
  await exercise('timeout','请求超时')
  return result
}

export const detail:Action={name:'getTicket',args:{project:'PAY',id:'PAY-103'}}
export async function tools(dir:string) {
  const service=await issues(join(dir,'tools.sqlite'))
  const log:Boundary[]=[]
  const read=paged(service.source,b=>log.push(b))
  try {
    const api=await serveReader(read)
    try {
      const mcp=await connectTickets(api.port)
      try {
        const local=ticketStore()
        const list:Action={name:'listTickets',args:{project:'PAY'}}
        const batch=await mcp.read(list)
        assert.deepEqual(batch,local.listTickets())
        const expected=local.getTicket('PAY-103')
        assert.deepEqual(await mcp.read(detail),expected)
        assert.deepEqual(await read(detail),expected)
        const hidden=await dispatch(demoSession,{name:'getTicket',args:{project:'PAY',id:'PAY-909'}},mcp.read)
        assert.equal(hidden.status,'empty')
        const before=log.length
        const other=await dispatch(demoSession,{name:'listTickets',args:{project:'LAB'}},mcp.read)
        assert.equal(other.status,'denied')
        assert.equal(log.length,before)
        assert.doesNotMatch(JSON.stringify(mcp.wire),/KITE|restricted/)
        return {mcp,log,expected,hidden:hidden.status,other:other.status,
          close:async()=>{try {await mcp.close()} finally {try {await api.close()} finally {await service.close()}}}}
      } catch(error) {await mcp.close();throw error}
    } catch(error) {await api.close();throw error}
  } catch(error) {await service.close();throw error}
}
