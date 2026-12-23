import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { inspect } from '../018/portfolio.ts'
import { verify } from './check.ts'
import example from './return.json' with { type:'json' }
import first from '../018/repair-observed.json' with { type:'json' }

function read(file: string) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

const [dir, id] = process.argv.slice(2)
if (!dir) {
  console.log('无个人档案，个人答辩待验')
} else if (dir === '--sample') {
  assert.ok(id, '请指定本次 R2BACK 的 evidence.json')
  const evidence = read(id)
  assert.equal(evidence.input.batch, example.batch, '不是 R2BACK 的记录')
  const row = first.results.find(r => r.id === 'R2')
  assert.ok(row && row.correct === false)
  console.log('018 R2', row.raw, '预期', row.expected)
  console.table(verify(evidence, example))
  for (const { body } of evidence.proof.versions) {
    assert.deepEqual(body.flagged.find((s:{asset:string}) => s.asset === 'B03'),
                     { asset:'B03', why:[row.expected] })
  }
  assert.deepEqual(evidence.proof.found.body.flagged,[{asset:'B03', why:[row.expected]}])
  console.log('R2BACK PASS 编号冲突已列入清单。公开样例，个人答辩待验')
} else {
  const check = inspect(dir)
  assert.ok(check.ids.includes(id), '请从 018 选一个原题号')
  const start = read(join(dir,'018.json'))
  const row = start.run.results.find((r:{id:string}) => r.id === id)
  console.log('018', start.project.user, start.project.job, id, row.raw, '预期',row.expected)
  for (const stage of ['052','087','095','100']) {
    const file = join(dir, stage + '.json')
    if (!existsSync(file)) {
      console.log(stage,'尚缺档案')
      continue
    }
    const { entry } = read(file)
    console.log(stage, entry.caseId === id ? '同题' : '另题，人工核对关联', entry)
  }
  console.log('下一步', check.next, '仅列记录，证据和结论请独立复核')
}
