import { count, type Ticket } from './report.ts'
import type { Message } from './model.ts'

export const schema = {
  type: 'object', additionalProperties: false, required: ['done', 'items'],
  properties: {
    done: { type: 'integer', minimum: 0 },
    items: { type: 'array', minItems: 1, items: {
      type: 'object', additionalProperties: false, required: ['id','status','source'],
      properties: {
        id: { type: 'string' }, status: { enum: ['已完成','阻塞'] }, source: { type: 'string' }
      }
    } }
  }
}
export function evidence(rows: Ticket[]) {
  return rows.map((row, i) => ({ ...row, source: 'T' + (i + 1) }))
}

export function draftMessages(rows: Ticket[], correction = ''): Message[] {
  return [
    { role: 'system', content: '只输出一个JSON对象，禁止解释或代码围栏。done为已完成的数量（整数），items原样复制全部工单数组，每项保留id、status、source。' },
    { role: 'user', content: '工单数组=' + JSON.stringify(evidence(rows)) + '\n' + correction + '输出 {"done":整数,"items":[全部工单]}。' }
  ]
}

type Draft = { done: number, items: ReturnType<typeof evidence> }
function hasShape(value: unknown): value is Draft {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 2) return false
  const { done, items } = value as Partial<Draft>
  return typeof done === 'number' && Number.isInteger(done) && done >= 0 &&
    Array.isArray(items) && items.length > 0 && items.every(item =>
      item !== null && typeof item === 'object' && Object.keys(item).length === 3 &&
      typeof item.id === 'string' && typeof item.source === 'string' &&
      ['阻塞','已完成'].includes(item.status))
}

type Review = { error: string, format: boolean } | { format: true, markdown: string }

export function checkDraft(rows: Ticket[], raw: string): Review {
  let draft: unknown
  try { draft = JSON.parse(raw) } catch { return { error: 'JSON 无法解析', format: false } }
  if (!hasShape(draft)) return { error: '字段或类型错误', format: false }
  const fail = (error: string) => ({ error, format: true })
  const bySource = new Map(evidence(rows).map(item => [item.source, item]))
  for (const item of draft.items) {
    const ref = bySource.get(item.source)
    if (!ref || ref.id !== item.id) return fail('来源错配或重复')
    if (ref.status !== item.status) return fail('状态不符')
    bySource.delete(item.source)
  }
  if (bySource.size) return fail('工单遗漏')
  const facts = count(rows)
  if (draft.done !== facts.done) return fail('完成数不符')
  const lines = draft.items.map(t => `- ${t.id} · ${t.status} [${t.source}]`)
  const markdown = ['# PAY 周报（私稿）', '', '完成数：' + facts.done,
    '阻塞编号：' + (facts.blocked.join('、') || '无'), '', ...lines].join('\n')
  return { format: true, markdown }
}

export async function makeDraft(rows: Ticket[], generate: (messages: Message[]) => Promise<string>) {
  const attempts = []
  let correction = ''
  for (let i = 0; i < 2; i++) {
    const messages = draftMessages(rows, correction)
    const start = performance.now()
    const raw = await generate(messages)
    const result = checkDraft(rows, raw)
    attempts.push({ messages, raw, ms: Math.round(performance.now() - start), ...result })
    if ('markdown' in result) return { attempts, markdown: result.markdown }
    correction = '上次' + result.error + '，请重新核对。'
  }
  return { attempts }
}
