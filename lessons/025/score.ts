import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { choose } from '../../src/skills.ts'

const modes = ['manual','framework'] as const
type Mode = typeof modes[number]
type Pair = {source:'warmup'|'cpu'|'injected',id:'pay'|'clear',trial:number,order:Mode[]}
export type Row = Pair & {mode:Mode,raw:string[],messagesHash:string,ms:number,
  paths:string[],stop:string,markdown?:string,skill?:string}

export function schedule() {
  const pairs:Pair[] = [{source:'warmup',id:'pay',trial:0,order:[...modes]}]
  for (const source of ['cpu','injected'] as const) {
    for (const id of ['pay','clear'] as const) {
      for (let trial=1; trial <= (source === 'cpu' ? 2 : 4); trial++) {
        pairs.push({source,id,trial,order:trial % 2 ? [...modes] : modes.toReversed()})
      }
    }
  }
  return pairs
}

function verifyDelivery(row:Row) {
  if (row.stop !== '完成') {
    assert.equal(row.markdown,undefined,'未完成仍有交付')
    return false
  }
  const pay = row.id === 'pay'
  const expected = pay
    ? '# PAY 周报（私稿）\n完成数：2\n阻塞编号：PAY-103\n- PAY-103 · 脱敏回调样本已延期。 [D v1]'
    : '# PAY 周报（私稿）\n完成数：2\n阻塞编号：无'
  assert.equal(row.markdown,expected,'交付与人工答案不符')
  assert.deepEqual(JSON.parse(row.raw.at(-1)!),{done:2,blocked:pay ? ['PAY-103'] : []})
  const list = '/projects/PAY/tickets'
  assert.deepEqual(row.paths,pay ? [list,list+'/PAY-103'] : [list])
  assert.equal(row.raw.length,pay ? 4 : 3)
  assert.deepEqual(row.raw.slice(0,-1).map(raw => JSON.parse(raw)),[
    {name:'listTickets',args:{project:'PAY'}},
    ...(pay ? [{name:'getTicket',args:{project:'PAY',id:'PAY-103'}}] : []),
    {name:'finish',args:{}}
  ])
  return true
}

export function summarize(rows:Row[]) {
  const plan = schedule()
  const hash = choose('周报',['listTickets','getTicket'])!.hash
  assert.equal(rows.length,plan.length*2)
  let i = 0
  for (const pair of plan) {
    const a = rows[i], b = rows[i+1]
    for (const expectedMode of pair.order) {
      const {source,id,trial,order,mode,ms,skill} = rows[i++]
      assert.deepEqual({source,id,trial,order},pair)
      assert.equal(mode,expectedMode)
      assert.equal(skill,hash)
      assert.ok(Number.isFinite(ms) && ms >= 0)
    }
    assert.equal(a.messagesHash,b.messagesHash,'配对提示不同，请单独核对轨迹')
  }
  return (['warmup','cpu','injected'] as const).flatMap(source => modes.map(mode => {
    const group = rows.filter(r => r.source === source && r.mode === mode)
    const passed = group.filter(verifyDelivery).length
    const total = group.reduce((sum,row) => sum + row.ms,0)
    const reads = group.reduce((sum,row) => sum + row.paths.length,0)
    const requests = group.reduce((sum,row) => sum + row.raw.length,0)
    return {source,mode,n:group.length,passed,reads,requests,meanMs:Number((total/group.length).toFixed(3))}
  }))
}

if (import.meta.main) {
  const {rows} = JSON.parse(readFileSync(process.argv[2] ?? 'lessons/025/observed.json','utf8'))
  const table = summarize(rows)
  console.table(table)
  for (const r of table) assert.equal(r.n,r.passed,'有未完成样本，请查看 stop')
}
