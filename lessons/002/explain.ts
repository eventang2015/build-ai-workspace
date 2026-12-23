import { sample, tasks } from './cards.ts'
import { qwen } from '../../src/model.ts'

const cards = tasks(sample.rows, sample.id, sample.now, sample.due)
const facts = { id:sample.id, blocked:cards.rule.output, result:cards.risk.output }
const template = facts.id + (facts.blocked ? ' 当前阻塞，' : ' 当前已完成，') + facts.result + '。'
console.log('规则结果', facts)
console.log('模板', template)

const useModel = process.argv.includes('--qwen')
const raw = useModel
  ? await qwen('请用一句中文向主管说明这张单的状态和到期结果。只根据给出的判断，不补原因。' + JSON.stringify(facts))
  : 'PAY-103 已延期。'
console.log(useModel ? '本机 Qwen 原答' : '固定错例，模型调用 0 次', JSON.stringify(raw))
const same = raw.trim() === template
console.log('完全相等', same)
console.log('交付', same ? raw.trim() : template)
