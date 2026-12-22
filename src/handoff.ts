import { complete, type Message } from './model.ts'

export type Passage = {id:string,project:string,text:string}
const unknown = '未核实'
export const fields = ['blocked','owner','due','source'] as const
export const schema = {type:'object',required:fields,additionalProperties:false,
  properties:Object.fromEntries(fields.map(key => [key,{type:'string'}]))}

// 仅覆盖这批教学材料里的明确句式，不推断参与人和日期。
export function binding(passage?:Passage) {
  if (passage && (passage.project !== 'PAY' || !/^M[1-9][0-9]*$/.test(passage.id))) {
    throw Error('未批准的项目或段落编号')
  }
  const match = passage?.text.match(/^PAY-103。([\u4e00-\u9fff]{1,8}组)须在(12月(?:[1-9]|[12]\d|3[01])日)前提供脱敏回调样本。$/u)
  return match && passage ? {owner:match[1],due:match[2] + '前',source:passage.id}
    : {owner:unknown,due:unknown,source:'无'}
}

export function verify(passage:Passage|undefined,raw:string) {
  const expected = {blocked:'PAY-103',...binding(passage)}
  let value
  try { value = JSON.parse(raw) } catch { return ['无法解析'] }
  if (!value || typeof value !== 'object' || Object.keys(value).length !== fields.length ||
      !fields.every(k => typeof value[k] === 'string')) return ['字段错误']
  return fields.filter(k => value[k].replaceAll(' ','') !== expected[k])
}

export async function supplement(draft:string,passage?:Passage,
  ask = async (messages:Message[]) => (await complete(messages,{schema})).content,examples:Message[] = []) {
  if (!draft.split('\n').includes('阻塞编号：PAY-103')) throw Error('需要已核实的 PAY-103 阻塞记录')
  const evidence = binding(passage)
  const messages:Message[] = [
    {role:'system',content:'只根据已核周报与所附原文。回答 JSON。blocked 写阻塞编号，owner 写交样负责组，due 写截止日期（保留前字），source 写交样段落编号。仅参会不代表负责。证据不足时 owner、due 均写未核实，source 写无。'},
    ...examples,
    {role:'user',content:draft + '\n问题：脱敏回调样本由谁负责、什么时候交？\n原文：' +
      (passage ? '[' + passage.id + '] ' + passage.text : '无')}
  ]
  const start = performance.now()
  const raw = await ask(messages)
  const errors = verify(passage,raw)
  const cite = evidence.source === '无' ? '' : ' [' + evidence.source + ']'
  const markdown = draft + '\n交样责任：' + evidence.owner + ' · 期限：' + evidence.due + cite
  return {messages,raw,errors,ms:Math.round(performance.now()-start),markdown}
}
