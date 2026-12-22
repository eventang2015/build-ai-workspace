import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import catalog from '../lessons/023/catalog.json' with {type:'json'}
import { Harness, Stopped, type Policy } from './harness.ts'
import { generate, weekly, type Generate } from './loop.ts'
import { actionSchema, toolNames, type ReadTool } from './tools.ts'

export function choose(input:string,discovered:string[],policy:Policy = {},version?:number,
  load = (file:string) => readFileSync(new URL('../lessons/023/' + file,import.meta.url),'utf8')) {
  const matches = catalog.filter(item => input.includes(item.keyword))
  if (matches.length !== 1) return
  const card = matches[0]
  const ids = input.match(/(?<![A-Za-z0-9_-])[A-Z]+-[0-9]+(?![A-Za-z0-9_-])/g) ?? []
  if (card.id === 'risk' && (ids.length !== 1 || !/^PAY-[1-9][0-9]*$/.test(ids[0]))) return
  const selected = version ?? card.current
  if (!card.versions.includes(selected)) throw Error('技能版本不存在')
  const file = card.id + '-' + selected + '.json'
  const text = load(file)
  const {title,instruction} = JSON.parse(text)
  if (typeof title !== 'string' || !title.trim() || typeof instruction !== 'string' ||
      !instruction.trim()) throw Error('技能正文无效')
  const allowed = toolNames.filter(name => discovered.includes(name) &&
    card.candidates.includes(name) && (!policy.allowed || policy.allowed.includes(name)))
  return {id:card.id,version:selected,file,hash:createHash('sha256').update(text).digest('hex'),
    ticket:card.id === 'risk' ? ids[0] : undefined,title,instruction,candidates:card.candidates,allowed}
}

export function withRules(instruction:string,calls:object[],ask:Generate = generate):Generate {
  return async (messages,schema,signal) => {
    const sent = messages.map((m,i) => i ? m : {...m,content:instruction + '\n' + m.content})
    const raw = await ask(sent,schema,signal)
    calls.push({sent,schema,raw})
    return raw
  }
}

export async function assist(input:string, read:ReadTool, discovered:string[],
  options:{policy?:Policy,version?:number,ask?:Generate,mode?:'fixed'|'agent'} = {}) {
  const skill = choose(input,discovered,options.policy,options.version)
  if (!skill) return {stop:'请指定周报或风险核对，风险核对需一个 PAY 编号'}
  const policy = {...options.policy,allowed:skill.allowed}
  const calls:object[] = []
  const ask = withRules(skill.instruction,calls,options.ask)
  if (skill.id === 'weekly') {
    if (!skill.allowed.includes('listTickets')) return {skill,modelCalls:calls,stop:'未获准读取列表'}
    const result = await weekly(options.mode ?? 'agent',read,ask,policy)
    const markdown = result.markdown?.replace(/^# .*$/m,() => '# ' + skill.title)
    return {skill,...result,modelCalls:calls,markdown}
  }
  const guard = new Harness(policy)
  try {
    if (!skill.allowed.includes('getTicket')) return {skill,modelCalls:calls,stop:'未获准读取详情'}
    guard.next()
    const schema = {oneOf:actionSchema.oneOf.filter(t => t.properties.name.const === 'getTicket')}
    const raw = await guard.run(signal => ask([{role:'user',content:'查 PAY 项目 ' + skill.ticket + ' 的风险。'}],schema,signal))
    let proposal
    try { proposal = JSON.parse(raw) } catch { return {skill,modelCalls:calls,stop:'动作无法解析'} }
    if (proposal?.args?.id !== skill.ticket) return {skill,modelCalls:calls,stop:'目标不符'}
    const result = await guard.execute(proposal,read)
    if (result.status !== 'ok') return {skill,modelCalls:calls,result,stop:result.status}
    const row = result.data
    if (Array.isArray(row) || row.id !== skill.ticket) return {skill,modelCalls:calls,stop:'工具返回不匹配'}
    const markdown = `# ${skill.title}\n${row.id} · ${row.status} · ${row.note} [${row.source} v${row.version}]`
    return {skill,modelCalls:calls,result,stop:'完成',markdown}
  } catch (error) {
    if (error instanceof Stopped) return {skill,modelCalls:calls,stop:error.message}
    throw error
  } finally { guard.close() }
}
