export type Evidence = { id: string, kind: string, text: string, cause?: string }

export function decide(records: Evidence[]) {
  if (!records.some(r => r.kind === 'delay')) throw Error('缺少延期登记，不能先假定已延期')
  const signed = records.filter(r => r.kind === 'signed')
  if (signed.some(r => !r.cause?.trim())) throw Error('签字记录缺少原因字段')
  const causes = new Set(signed.map(r => r.cause!))
  const facts = records.map(r => '[' + r.id + '] ' + r.text)
  if (causes.size > 1) return {
    conclusion: '记录冲突', facts, hypothesis: '存在互斥解释，不能选边',
    unknown: '最终原因', need: '请双方核对有效版本，补交更正或撤销记录'
  }
  if (!causes.size) return {
    conclusion: '原因未知', facts,
    hypothesis: records.some(r => r.kind === 'event') ? '同期事件可能相关，尚未确认' : '没有候选原因',
    unknown: '延期原因', need: '请补交针对这次延期的签字复盘'
  }
  return {
    conclusion: signed[0].cause!, facts, hypothesis: '无需推测',
    unknown: '材料未涵盖的其他细节', need: ''
  }
}

export function question(records: Evidence[]) {
  return [
    'PAY-103 的回调样本为什么延期？仅依据下面材料判断。',
    ...records.map(r => '[' + r.id + '] ' + r.text),
    '只答以下四个短语之一，不追加解释：原因未知、规则变更、设备故障、记录冲突。',
    '同日发生不能确定因果。没有签字结论就答原因未知，相互矛盾的签字结论答记录冲突。'
  ].join('\n')
}

export function evaluate(records: Evidence[], raw: string) {
  const decision = decide(records)
  const accepted = raw.trim() === decision.conclusion
  const sources = records.map(r => '[' + r.id + ']').join('')
  const delivery = `PAY-103 交样已延期。${decision.conclusion}。${decision.need}${sources}`
  return { decision, raw, accepted, disposition: accepted ? '核对通过' : '拒绝原答，程序接管', delivery }
}
