import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { selectModel, build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { chat, type Message } from '../../src/model.ts'
import { fingerprint } from './score.ts'

export function verifyProject(p:unknown) {
  assert.ok(p && typeof p === 'object')
  const project = p as Record<string,unknown>
  const text = (v:unknown):string => {
    assert.ok(typeof v === 'string' && v.trim().length > 0,'请填写非空文本')
    return v.trim()
  }
  for (const k of ['user','job','baseline','success']) text(project[k])
  const instruction = text(project.instruction)
  assert.ok(Array.isArray(project.cases) && project.cases.length >= 2,'至少两个反例')
  const seen = new Set<string>()
  const inputs = new Set<string>()
  return project.cases.map(row => {
    const id = text(row.id)
    const input = text(row.input)
    const expected = text(row.expected)
    const forbidden = text(row.forbidden)
    assert.ok(!seen.has(id) && !inputs.has(input),'编号或输入重复')
    assert.ok(!expected.includes(forbidden),'期望与禁止项矛盾')
    seen.add(id)
    inputs.add(input)
    const messages: Message[] = [{role:'system',content:instruction},{role:'user',content:input}]
    return { id, messages, expected, forbidden }
  })
}

if (import.meta.main) {
  const p = JSON.parse(readFileSync(process.argv[2] ?? 'lessons/018/repair.json','utf8'))
  const jobs = verifyProject(p)
  const card = selectModel()
  await withModel(card, async readyMs => {
    const results = []
    for (const job of jobs) {
      const start = performance.now()
      const raw = await chat(job.messages)
      results.push({...job,ms:Math.round(performance.now()-start),raw,
        correct:raw.trim() === job.expected, forbiddenHit:raw.includes(job.forbidden)})
    }
    writeFileSync('.local/project-run.json',JSON.stringify({card,build,readyMs,
      projectHash:fingerprint(p),maxTokens:128,temperature:0,results},null,2))
    console.table(results.map(({id,correct,forbiddenHit}) => ({id,correct,forbiddenHit})))
  })
}
