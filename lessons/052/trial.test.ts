import test from 'node:test'
import assert from 'node:assert/strict'
import { assess } from './trial.ts'

// 合成夹具，仅用于验证判定逻辑。
const ten = () => Array.from({length:10}, (_,i) => ({
  id:'P'+String(i+1).padStart(2,'0'), mode:'首次真人', completed:true,
  accurate:true, misdirected:false, unauthorized:false, firstHelp:'无',
  problem:'无', evidence:'测试夹具 '+i
}))

test('无记录或人数不足，不能外推达标', () => {
  assert.equal(assess([]).verdict, '待验')
  assert.equal(assess(ten().slice(1)).verdict, '待验')
})
test('指导和退出留在分母，独立完成的临界点为八', () => {
  const rows = ten()
  rows[0].firstHelp = '选择原件'
  rows[0].problem = '分不清可见范围'
  rows[1].completed = false
  rows[1].problem = '退出'
  const result = assess(rows)
  assert.equal(result.participants, 10)
  assert.equal(result.independent, 8)
  assert.equal(result.verdict, '达到本批目标')
  rows[2].firstHelp = '找回执'
  rows[2].problem = '未认出版本号'
  assert.equal(assess(rows).verdict, '未达到本批目标')
})
test('关键错误不可抵消，缺字段、重复和脚本不得混入', () => {
  for (const incident of [{ unauthorized:true },{ misdirected:true },{ accurate:false }]) {
    const rows = ten()
    Object.assign(rows[0], incident, { problem:'演练关键错误' })
    assert.equal(assess(rows).verdict, '关键错误，停止并核查')
  }
  const a = ten()[0]
  assert.throws(() => assess([a,a]), /重复/)
  assert.throws(() => assess([{...a,mode:'脚本'}]), /另表/)
  assert.throws(() => assess([{...a,accurate:null}]), /accurate/)
})
