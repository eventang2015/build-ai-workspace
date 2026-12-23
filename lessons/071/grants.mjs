import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
if (!process.argv[2]) throw Error('请指定本次 race 目录')
const load = name => JSON.parse(readFileSync(join(process.argv[2],name+'.json'),'utf8'))
const source = load('before')
const candidate = load('after')
function access(data) {
  return data.grants.filter(r=>r.user==='陈' && r.allowed===1 && r.version===1).map(r=>r.source).sort()
}
assert.deepEqual(source.embeddings,candidate.embeddings)
assert.deepEqual(source.grants,candidate.grants)
assert.deepEqual(access(candidate),['MIN','REQ'])
candidate.grants = candidate.grants.filter(r=>!(r.user==='陈' && r.source==='MIN'))
assert.deepEqual(source.embeddings,candidate.embeddings)
assert.deepEqual(access(candidate),['REQ'])
const previous = candidate.checks.find(r=>r.user==='陈')
const invalid = previous.lists.flat().filter(r=>!access(candidate).includes(r.key.split(':')[0]))
assert.ok(invalid.length>0)
console.log('迁移对照失败，向量不变但原榜存在失权项',invalid.map(r=>r.key))
