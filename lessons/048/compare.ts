import assert from 'node:assert/strict'
import { openEncoder } from '../../encoder/runtime.mjs'
import { openVectors } from '../../src/vector.ts'
import { openTeam } from '../../src/team.ts'
import { search, locate } from '../../src/indexed.ts'
import { prepareFiles, retrieveSelected } from '../../src/selection.ts'
import { author } from '../044/sample.ts'
import { ReportDenied } from '../../src/application.ts'

// 旧团队检索只在没有个人上传的隔离样本上对照，不作为工作台的回退入口。
const db = openTeam(':memory:', openVectors)
try {
  const model = await openEncoder()
  try {
    await prepareFiles(db, model.encode)
    const questions: string[] = []
    const capture = (text: string) => {
      questions.push(text)
      return model.encode(text)
    }
    const one = await retrieveSelected(db, author, ['REQ'], capture)
    const both = await retrieveSelected(db, author, ['REQ','MIN'], capture)
    const old = await search(db, capture, questions[0])
    assert.equal(questions.length, 3)
    assert.equal(new Set(questions).size, 1)
    assert.ok(old.keys.length > 0 && old.keys.length <= 3)
    assert.deepEqual(one.map(h => h.id), ['REQ'])
    assert.deepEqual(both.map(h => h.id).sort(), ['MIN','REQ'])
    for (const hit of [...one, ...both]) {
      assert.equal(hit.key.split(':')[0], hit.id, '片段越出指定文件')
      assert.equal(locate(db, hit.key)?.text, hit.text)
    }
    console.log(questions[0])
    console.log('035 候选', old.keys)
    console.log('048 单选', one.map(h => h.key))
    console.table(both.map(({ key, page, text }) => ({ key, page, text })))
    await assert.rejects(retrieveSelected(db, author, [], model.encode), ReportDenied)
    console.log('SCOPE PASS 单选 1 双选 2 空选拒绝')
  } finally { await model.close() }
} finally { db.close() }
