import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { verifyProject } from './project.ts'
import { fingerprint } from './score.ts'

export const stages = ['018','026','035','041','045','052','057','064','070','077','081','087','095','100']
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
function save(dir: string, stage: string, data: unknown) {
  // 只创建新文件，重复执行不能抹掉原始记录。
  writeFileSync(join(dir, stage + '.json'), JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
}

type Run = { projectHash: string, results: Array<{id: string, messages: unknown, expected: string,
  forbidden: string, raw: string, correct: boolean, forbiddenHit: boolean }> }

function validateStart(project: unknown, run: Run) {
  const jobs = verifyProject(project)
  assert.equal(run.projectHash, fingerprint(project), '运行记录不属于这份需求')
  assert.equal(run.results.length, jobs.length, '题数变化')
  for (const [i, job] of jobs.entries()) {
    const row = run.results[i]
    const { id, messages, expected, forbidden } = row
    assert.deepEqual({ id, messages, expected, forbidden }, job, '题目或预期有变')
    assert.ok(typeof row.raw === 'string' && row.raw.trim(), '缺少原答')
    assert.equal(row.correct, row.raw.trim() === expected, '原答与判定不符')
    assert.equal(row.forbiddenHit, row.raw.includes(forbidden), '禁止项判定不符')
  }
  return jobs.map(j => j.id)
}

export function begin(dir: string, project: unknown, run: Run) {
  validateStart(project, run)
  mkdirSync(dir, { recursive: true })
  save(dir, '018', { project, run })
}

function validateEntry(entry: unknown, ids: string[]) {
  assert.ok(entry && typeof entry === 'object', '需要一份篇末记录')
  const fields = entry as Record<string, unknown>
  assert.ok(typeof fields.caseId === 'string' && ids.includes(fields.caseId), '请关联一个 018 原题号')
  for (const key of ['version','change','prediction','observed','decision','evidence','pending']) {
    assert.ok(typeof fields[key] === 'string' && fields[key].trim(), '请填写 ' + key)
  }
}

export function inspect(dir: string) {
  const first = read(join(dir, '018.json'))
  const ids = validateStart(first.project, first.run)
  const files = readdirSync(dir).filter(f => /^\d{3}\.json$/.test(f)).sort()
  assert.deepEqual(files, stages.slice(0, files.length).map(s => s + '.json'), '篇末档案缺失或顺序不符')
  let last = fingerprint(first)
  for (const file of files.slice(1)) {
    const record = read(join(dir, file))
    assert.equal(record.stage + '.json', file, '课次错位')
    assert.equal(record.prev, last, '前一篇记录发生了变化')
    validateEntry(record.entry, ids)
    last = fingerprint(record)
  }
  return { ids, last, next: stages[files.length] ?? '已到 100，答辩由复核人裁决' }
}

export function append(dir: string, stage: string, entry: unknown) {
  const { ids, last, next } = inspect(dir)
  assert.ok(stages.includes(stage) && stage === next, '请先核对课次，应为 ' + next)
  validateEntry(entry, ids)
  save(dir, stage, { stage, prev: last, entry })
}

if (import.meta.main) {
  const [op, dir, a, b] = process.argv.slice(2)
  if (!dir) throw Error('请指定个人档案目录，参阅 docs/portfolio.md')
  if (op === 'start') begin(dir, read(a), read(b))
  else if (op === 'add') append(dir, a, read(b))
  else if (op !== 'check') throw Error('操作应为 start、add 或 check')
  console.log('档案结构检查（不判业务成败）', inspect(dir))
}
