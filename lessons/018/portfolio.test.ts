import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { begin, append, inspect, stages } from './portfolio.ts'
import project from './repair.json' with { type:'json' }
import run from './repair-observed.json' with { type:'json' }

function fresh() {
  mkdirSync('.local', { recursive: true })
  return mkdtempSync('.local/portfolio-')
}
const note = { caseId:'R2', version:'个人试验 2', change:'改用只读查询', prediction:'拒放',
  observed:'转人工', decision:'不写设备', evidence:'虚构表单 2', pending:'真人' }

test('首份归档保留原答，错版本和覆盖均被拒绝', () => {
  const dir = fresh()
  assert.throws(() => begin(dir, { ...project, job:'换题' }, run), /不属于/)
  const copy = structuredClone(run)
  copy.results[1].correct = true
  assert.throws(() => begin(dir, project, copy), /原答与判定不符/)
  begin(dir, project, run)
  assert.throws(() => begin(dir, project, run), /EEXIST/)
  assert.deepEqual(inspect(dir).ids, ['R1','R2'])
})

test('按篇承接，拒绝跳篇、换题和缺证，能发现旧记录被改或丢失', () => {
  const dir = fresh()
  begin(dir, project, run)
  assert.throws(() => append(dir, '035', note), /026/)
  assert.throws(() => append(dir, '026', {...note, caseId:'X'}), /原题号/)
  assert.throws(() => append(dir, '026', {...note, evidence:' '}), /evidence/)
  // 同一夹具只检查跨篇文件结构，不代表学员提交了这些成果。
  for (const stage of stages.slice(1)) append(dir, stage, note)
  assert.match(inspect(dir).next, /裁决/)
  const path = join(dir, '026.json')
  const prior = readFileSync(path, 'utf8')
  writeFileSync(path, prior.replace('转人工', '放行'))
  assert.throws(() => inspect(dir), /发生了变化/)
  unlinkSync(path)
  assert.throws(() => inspect(dir), /缺失/)
})
