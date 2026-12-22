import type { DatabaseSync } from 'node:sqlite'
import { initPreferences, type Subject } from '../../src/preferences.ts'
import { formatSession, formatState } from '../../src/format.ts'
import { initRecall, remember } from '../../src/semantic.ts'
import { prepareRankCorpus, expected } from '../033/sample.ts'
import type { Encode } from '../../src/revisions.ts'

export const lin={user:'林',project:'PAY'}
export const ops={user:'林',project:'OPS'}
export const chen={user:'陈',project:'PAY'}
export const query='周报请概括要点，PAY-103 脱敏回调样本由谁在何时提交？'
export const time=Date.UTC(2026,11,18)
export const day=86400000

// 用固定、显式确认的候选建立对照，不重测 037 的模型分类。
export function confirm(db:DatabaseSync,scope:Subject,value:'明细'|'摘要') {
  const s=formatSession(db,scope)
  s.offer('以后只写'+value,JSON.stringify({term:'长期',value}))
  s.decide(true)
  return formatState(db,scope).id!
}

export async function seed(db:DatabaseSync,encode:Encode) {
  initPreferences(db)
  initRecall(db)
  await prepareRankCorpus(db)
  const author=await remember(db,lin,{kind:'format',ref:confirm(db,lin,'摘要')},time+7*day,encode)
  const other=await remember(db,ops,{kind:'format',ref:confirm(db,ops,'明细')},time+7*day,encode)
  const member=await remember(db,chen,{kind:'format',ref:confirm(db,chen,'明细')},time+7*day,encode)
  const fact=await remember(db,lin,{kind:'fact',ref:expected},time+day,encode)
  return {author,other,member,fact}
}
