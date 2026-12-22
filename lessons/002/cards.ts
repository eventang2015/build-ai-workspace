import { count, readTickets, type Ticket } from '../../src/report.ts'

// 同一份状态表，另给本题一个观察时刻和约定截止时刻。
export const sample = {
  rows: readTickets(new URL('../000/pay.json', import.meta.url)),
  id: 'PAY-103', now: '2026-12-18T10:00:00+08:00', due: '2026-12-20T18:00:00+08:00'
}

export function tasks(rows: Ticket[], id: string, now: string, due: string) {
  const ticket = rows.find(t => t.id === id)
  if (!ticket) throw Error('缺少目标工单')
  const remaining = Date.parse(due) - Date.parse(now)
  if (!Number.isFinite(remaining)) throw Error('日期不可解析')
  const blocked = count(rows).blocked.includes(id)
  const status = blocked ? '阻塞' : '已完成'
  const rule = {
    input: ticket, method: '按状态判断', output: blocked,
    evidence: '当前状态行', wrong: !blocked
  }
  // 两种状态中只有阻塞代表尚未完成。到截止时刻仍未完成即记为逾期。
  const future = blocked && remaining > 0
  const risk = {
    input: { id, status, now, due }, method: '用带到期结果的历史工单学习',
    target: '到截止时刻是否仍未完成',
    output: future ? '待预测，结果未知' : blocked ? '已到期未完成' : '已完成，不做未来预测',
    evidence: '到期时的完成记录', wrong: future ? '已经延期' : '继续预测未来结果'
  }
  const summary = {
    input: { id, status }, method: '生成候选句，按已知事实核对',
    output: `${id} 当前状态为${status}。`,
    evidence: '工单编号和状态', wrong: `${id} 因人员不足已经延期。`
  }
  return { rule, risk, summary }
}

export function checkSentence(expected: string, candidate: string) {
  // 教学用封闭句式，不对自由文本做语义推断。
  return candidate === expected
}

if (import.meta.main) {
  const start = performance.now()
  const cards = tasks(sample.rows, sample.id, sample.now, sample.due)
  console.log(JSON.stringify(cards, null, 2))
  const candidate = process.argv[2] ?? cards.summary.output
  if (!checkSentence(cards.summary.output, candidate)) {
    console.error('拒绝交付：只能陈述已核对的编号和状态')
    process.exitCode = 2
  } else {
    console.log('可交付', candidate)
  }
  console.log('耗时 ms', (performance.now() - start).toFixed(2))
}
