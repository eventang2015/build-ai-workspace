import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { build, selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { assemble, runTurn, type Turn } from '../../src/budget.ts'
import { measureChat, properties } from '../../src/tokenizer.ts'
import { count, readTickets } from '../../src/report.ts'

const facts = count(readTickets('lessons/000/pay.json'))
const reserve = 128
function sample(n: number, required = false): Turn {
  const note = '旧附件，排版占位符：' + ' x'.repeat(n)
  return {
    system: { role:'system', content:'根据最后的已核事实，只答阻塞工单编号。' },
    history: required ? [] : [
      [{role:'user',content:note}, {role:'assistant',content:'收到。'}],
      [{role:'user',content:'本周进度如何？'}, {role:'assistant',content:'请提供本周数据。'}]
    ],
    question: { role:'user', content:(required ? note + '\n' : '') + '已核事实：' + JSON.stringify(facts) + '。哪张阻塞？' }
  }
}

const card = selectModel()
await withModel(card, async readyMs => {
  const { window, template } = await properties()
  const repeats = window - reserve - await measureChat(assemble(sample(0)))
  assert.ok(repeats > 0)
  const results = []
  for (const [id, turn] of [
    ['exact', sample(repeats)], ['one-over', sample(repeats + 1)], ['required', sample(window,true)]
  ] as const) {
    const full = await measureChat(assemble(turn))
    if (id !== 'required') assert.equal(full + reserve, window + Number(id === 'one-over'))
    const result = await runTurn(turn, window, reserve)
    if (result.calls) {
      assert.notEqual(id,'required')
      assert.equal(result.plan.dropped, Number(id === 'one-over'))
      if (result.input !== null) assert.equal(result.input,result.plan.tokens)
      console.log(id, full, result.plan.tokens, result.input, result.output, result.finish, result.raw)
    } else {
      assert.equal(id,'required')
      console.log(id, full, result.plan.error, '生成请求', result.calls)
    }
    results.push({id,full,turn,...result})
  }
  writeFileSync('.local/budget.json', JSON.stringify({card,build,readyMs,window,reserve,repeats,
    templateHash:createHash('sha256').update(template).digest('hex'),temperature:0,results},null,2))
})
