import assert from 'node:assert/strict'
import { request } from '../069/archive.mjs'

async function download(site,token,id) {
  const response=await fetch(site.origin+'/api/copies/'+id+'/word',{
    redirect:'error',headers:{Origin:site.origin,Authorization:'Bearer '+token}})
  const bytes=Buffer.from(await response.arrayBuffer())
  if(response.ok) {
    assert.equal(response.headers.get('cache-control'),'no-store')
    assert.match(response.headers.get('content-type'),/wordprocessingml/)
    assert.equal(bytes.subarray(0,2).toString(),'PK')
  } else {
    assert.equal(response.status,403)
    assert.ok(!bytes.includes('PAY-'))
  }
  return {status:response.status,wordBytes:response.ok?bytes.length:0}
}

export async function probe(site,{a,b,receipt},id,open) {
  const page=await request(site,b,'copies/'+id)
  const word=await download(site,a,id)
  assert.equal(page.status,open?200:403)
  assert.equal(word.status,page.status)
  if(open) {
    assert.equal(page.body.digest,receipt.digest)
    assert.equal((await download(site,b,id)).status,403)
  } else assert.equal(page.body.view,undefined)
  return {read:page.status,...word}
}

export async function compare(site,sample) {
  const {a,receipt}=sample
  const {experiment}=site.publications
  const results=[]
  for(const mode of ['saga','tcc','hybrid']) {
    for(const fault of ['before','notified','none']) {
      const interrupt=Error('在指定位置停止')
      const trace=[]
      let item,end
      try {
        end=await experiment.publish(a,receipt.id,receipt.digest,mode,async(phase,current)=>{
          item=current
          const open=phase!=='before'||mode==='saga'
          const step=await experiment.state(item)
          const access=await probe(site,sample,item.id,open)
          assert.equal(step.grant.revision,open?1:0)
          assert.equal(!!step.notice?.receipt,phase==='notified')
          trace.push({phase,permission:step.grant.revision,notice:step.notice?.revision??null,...access})
          if(phase===fault) throw interrupt
        })
        assert.equal(fault,'none')
      } catch(error) {
        if(error!==interrupt) throw error
        end=await experiment.cancel(a,item)
        assert.deepEqual(await experiment.cancel(a,item),end)
      }
      const final=await probe(site,sample,item.id,fault==='none')
      const steps=[end.grant.steps,end.notice.steps]
      const operations=steps.flat().length
      const early=Number(trace[0].read===200)
      const sent=Number(!!end.notice.receipt),corrected=Number(!!end.notice.correction)
      assert.equal(sent,Number(fault!=='before'))
      assert.equal(corrected,Number(fault==='notified'))
      assert.equal(early,Number(mode==='saga'))
      assert.equal(end.stopped,fault!=='none')
      const normal={saga:2,tcc:4,hybrid:3}
      const expected=fault==='before'?(mode==='tcc'?4:3):normal[mode]+(fault==='notified'?2:0)
      assert.equal(operations,expected)
      results.push({mode,fault,early,final,sent,corrected,operations,steps,trace})
      // 先登记成功时刻的状态，再关闭这组试验的独立链接，避免干扰下一轮。
      if(fault==='none') await experiment.cancel(a,item)
    }
  }
  return results
}
