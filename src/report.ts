import { readFileSync } from 'node:fs'

export type Ticket = { id: string, status: '已完成' | '阻塞' }
export type Facts = { done: number, blocked: string[] }

export function readTickets(file: string | URL): Ticket[] {
  const rows: unknown = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(rows) || !rows.length) throw Error('需要非空工单数组')
  const seen = new Set<string>()
  return rows.map(row => {
    if (typeof row?.id !== 'string' || !/^[A-Z]+-\d+$/.test(row.id)
        || !['已完成', '阻塞'].includes(row.status)) throw Error('编号或状态不合法')
    if (seen.has(row.id)) throw Error('编号重复 ' + row.id)
    seen.add(row.id)
    return { id: row.id, status: row.status }
  })
}

export function count(rows: Ticket[]): Facts {
  const done = rows.filter(t => t.status === '已完成').length
  const blocked = rows.filter(t => t.status === '阻塞').map(t => t.id)
  return { done, blocked }
}

export function prompt(rows: Ticket[]) {
  return [
    '根据工单写中文周报。只返回三行，不要加标题、列表或代码块。',
    '第一行写“完成数：”后接阿拉伯数字。第二行写“阻塞编号：”后接编号，多个用逗号分隔，没有写“无”。',
    '第三行写“说明：”后接一句现状，不推测原因或日期。',
    JSON.stringify(rows)
  ].join('\n')
}

export function factsPrompt(facts: Facts) {
  return [
    '将这两行已核实的统计原样输出，在第三行补充一句中文说明。只输出三行纯文本，每行结尾不要空格。',
    '完成数：' + facts.done,
    '阻塞编号：' + (facts.blocked.join(',') || '无'),
    '说明：请概括当前进展，不要猜测原因或时间。'
  ].join('\n')
}

export function review(facts: Facts, raw: string) {
  const match = /^完成数[：:] *(0|[1-9]\d*)\n阻塞编号[：:] *([^\n]+)\n说明[：:] *([^\n]+)$/u
    .exec(raw.trim().replaceAll('\r\n', '\n'))
  if (!match || !match[3].trim()) return { error: '需要三行，检查字段名和说明' }
  if (match[1] !== String(facts.done)) return { error: '完成数不符' }
  const text = match[2].trim()
  const ids = text === '无' ? [] : text.split(/[,，]/).map(s => s.trim()).sort()
  const expected = facts.blocked.toSorted()
  if (ids.length !== expected.length || ids.some((id, i) => id !== expected[i])) {
    return { error: '阻塞编号不符' }
  }
  // 自由文字尚未逐句核实，保留在原答，交付只用本机复算的字段。
  const list = facts.blocked.join('、') || '无'
  return { delivery: `本批完成 ${facts.done} 项，阻塞编号为${list}。` }
}
