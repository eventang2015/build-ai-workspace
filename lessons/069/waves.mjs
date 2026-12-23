import assert from 'node:assert/strict'

// 清单来自各成果生成时的输入，边表来自待核查的存储。
const inputs = {B:['A'],C:['B'],D:['B']}
const stored = [['A','B'],['B','C'],['B','D']]
function inspect(edges) {
  const seen = new Set(['A'])
  let layer = ['A']
  while (layer.length) {
    console.log('新增',layer,'累计',[...seen])
    const next = new Set()
    for (const [parent,child] of edges) {
      if (layer.includes(parent) && !seen.has(child)) next.add(child)
    }
    layer = [...next]
    for (const id of layer) seen.add(id)
  }
  const gaps = []
  for (const [child,parents] of Object.entries(inputs)) {
    for (const parent of parents) {
      if (!edges.some(([a,b])=>a===parent && b===child)) gaps.push(parent+'→'+child)
    }
  }
  console.log('缺边',gaps)
  return [[...seen].sort(),gaps]
}
assert.deepEqual(inspect(stored),[['A','B','C','D'],[]])
assert.deepEqual(inspect(stored.filter(([,b])=>b!=='C')),[['A','B','D'],['B→C']])
assert.deepEqual(inspect(stored.slice(1)),[['A'],['A→B']])
