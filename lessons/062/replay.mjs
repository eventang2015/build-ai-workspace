import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { question,route } from '../../src/investigation-plan.ts'
import { InvalidRequest } from '../../src/errors.ts'

// 离线复核一次调试记录。既不请求模型也不执行工具。
const rows=JSON.parse(readFileSync(new URL('./proposals.json',import.meta.url),'utf8'))
assert.equal(rows.length,4)
assert.deepEqual(rows[1].messages,question('PAY-103 阻塞 脱敏回调样本已延期。'))
assert.throws(()=>route(rows[0].result.content,true),InvalidRequest)
for(const row of rows.slice(1)) assert.equal(route(row.result.content,true),'minutes')
for(const {n,result} of rows) {
  assert.equal(n,result.usage.prompt_tokens)
  assert.equal(result.finish,'stop')
}
console.log('PROPOSALS PASS',rows.length,'rejected',1)
