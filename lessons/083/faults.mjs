import assert from 'node:assert/strict'
import { step } from '../../src/steps.ts'
import { selected } from '../../src/selection.ts'
import { member } from '../../src/team.ts'
import { nearest } from '../../src/vector.ts'
import { team } from '../../src/library.ts'
import { binding,supplement,verify,schema } from '../../src/handoff.ts'
import { readTask } from '../../src/tasks.ts'

export async function diagnose(site,sample,encode,engine) {
  const {task,a}=sample
  const {db,book}=site
  function check() {
    const current=readTask(db,a,task)
    assert.ok(current.draft.sources.includes('MIN@1'))
    assert.ok(current.draft.markdown.includes('PAY-103'))
    selected(db,member(db,a,'PAY'),['MIN'])
  }
  const missing={blocked:'PAY-103',owner:'未核实',due:'未核实',source:'无'}
  const failures=[]
  for(const fault of ['omit','wrong']) {
    await book.related(task,'handoff',async()=>{
      check()
      const passage=await step('handoffSearch',async()=>{
        const vector=await encode('PAY-103 谁应在什么时候提供脱敏回调样本')
        check()
        const hits=nearest(db,{...team,ids:['MIN']},vector,25)
        const pick=hits.find(({chunk:c})=>c.key==='MIN:1:2:line:61:90')
        assert.ok(pick)
        const item={id:'M1',project:'PAY',text:pick.chunk.text.trim()}
        assert.equal(binding(item).owner,'测试组')
        // 测试故障一，检索器漏掉能支持结论的命中。
        return fault==='omit'?undefined:item
      },p=>Number(!!p))
      const result=await supplement('阻塞编号：PAY-103',passage,async messages=>{
        check()
        const response=await step('handoffModel',()=>engine.invoke(messages,{schema}))
        return response.content
      })
      check()
      // 故障二发生在生成返回处。原答另存，只改变交给校验的候选。
      const candidate=fault==='omit'?result.markdown.split('\n').at(-1):
        '交样责任：'+missing.owner+' · 期限：'+missing.due
      const errors=await step('handoffCheck',async()=>
        verify(passage,fault==='omit'?result.raw:JSON.stringify(missing)),e=>Number(!e.length))
      failures.push({fault,candidate,rawErrors:result.errors,checked:errors})
    })
  }
  assert.equal(failures[0].candidate,failures[1].candidate)
  assert.deepEqual(failures[1].checked,['owner','due','source'])
  check()
  return failures
}

// 诊断只接收追踪记录，不使用实验分组和原始提示。
export function locate(rows) {
  return rows.filter(s=>s.name==='handoff').map(group=>{
    const parts=rows.filter(s=>s.parent===group.spanId&&s.traceId===group.traceId)
    const get=name=>parts.find(s=>s.name===name)
    if(parts.length!==3||parts.some(s=>s.failed)||!get('handoffModel')||!get('handoffSearch')||!get('handoffCheck')) return 'incomplete'
    if(get('handoffSearch')?.value===0) return 'retrieval'
    if(get('handoffSearch')?.value===1&&get('handoffCheck')?.value===0) return 'generation'
    return 'unknown'
  })
}
