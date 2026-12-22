import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openVectors } from '../../src/vector.ts'
import { locate } from '../../src/indexed.ts'

type Report = {user:string,project:string,from:string,first:string,markdown:string}
function load(action:string):Report[] {
  return JSON.parse(readFileSync('.local/order-'+action+'.json','utf8')).reports
}
const rows = [...load('once'),...load('compare')]
assert.deepEqual(rows.map(r=>[r.user,r.project,r.from,r.first]),[
  ['林','PAY','本次','risk'],['林','PAY','默认','total'],
  ['林','PAY','已保存','risk'],['陈','PAY','默认','total'],
  ['林','OPS','默认','total'],['林','PAY','本次','total']
])
const db=openVectors('.local/pay-index.sqlite')
try {
  for (const row of rows) {
    const text=row.markdown
    const firstLine=text.split('\n')[1]
    assert.ok(firstLine.startsWith(row.first==='risk'?'阻塞编号：':'完成数：'))
    if (row.project==='OPS') {
      assert.doesNotMatch(text,/PAY|M1|交样/)
      assert.match(text,/完成数：1\n阻塞编号：OPS-8/)
      continue
    }
    assert.match(text,/完成数：2/)
    assert.match(text,/阻塞编号：PAY-103/)
    const key=text.match(/\n\[M1\] (MIN:\S+) /)?.[1]
    assert.ok(key,'需要可读的纪要。若已撤权，请在全新目录检验有引文场景')
    const location=locate(db,key)
    assert.ok(location && text.includes(location.text) && text.includes(location.label))
    assert.deepEqual(text.split('\n').sort(),rows[0].markdown.split('\n').sort())
  }
} finally {db.close()}
console.log('ORDER PASS',rows.length)
