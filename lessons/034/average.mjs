import assert from 'node:assert/strict'
import { metrics } from './score.ts'

for (const second of ['BXY','BCY']) {
  const rows = [['XAY','A'],[second,'BCD'],['XYZ','']].map(([top,gold]) => {
    const {recall} = metrics([...top],[...gold])
    const hits = [...top].filter(key=>gold.includes(key)).length
    return {top,gold,hits,total:gold.length,recall}
  })
  console.table(rows)
  assert.equal(rows[2].recall,null)
  const eligible = rows.filter(row=>row.recall !== null)
  const sum = name => eligible.reduce((acc,row)=>acc+row[name],0)
  const macro = sum('recall')/eligible.length
  const micro = sum('hits')/sum('total')
  console.log({macro,micro})
  assert.ok(Math.abs(macro-(second==='BXY'?2/3:5/6))<1e-12)
  assert.equal(micro,second==='BXY'?1/2:3/4)
}
