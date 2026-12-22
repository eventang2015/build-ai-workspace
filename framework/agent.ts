import './offline.ts'
import { AIMessage, createAgent, createMiddleware, MiddlewareError, ToolInvocationError, tool } from 'langchain'
import { BaseChatModel } from '@langchain/core/language_models/chat_models'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { Harness, Stopped, type Policy } from '../src/harness.ts'
import { choose, withRules } from '../src/skills.ts'
import { draftFrom, menu, observe, pending, question, reportRequest, totals, validFinish,
  type Generate, type State } from '../src/loop.ts'
import { authorize, type Action, type ReadTool } from '../src/tools.ts'

export async function frameworkWeekly(read:ReadTool, discovered:string[],
  options:{ask?:Generate,policy?:Policy} = {}) {
  const skill = choose('周报',discovered,options.policy)!
  const guard = new Harness({...options.policy,allowed:skill.allowed})
  const state:State = {details:[]}
  const modelCalls:object[] = []
  const steps:string[] = []
  const ask = withRules(skill.instruction,modelCalls,options.ask)
  const end = (stop:string,markdown?:string) => ({skill,modelCalls,steps,stop,markdown,events:guard.events})

  class LocalModel extends BaseChatModel {
    _llmType() { return 'local-pay' }
    bindTools() { return this }
    async _generate() {
      const raw = await guard.run(signal => ask(question(state),menu,signal))
      let action
      try { action = JSON.parse(raw) } catch { throw new Stopped('动作无法解析') }
      let message:AIMessage
      if (action?.name === 'finish') {
        if (!validFinish(action)) throw new Stopped('停止参数错误')
        if (!state.rows || pending(state)?.length) throw new Stopped('证据不足')
        const request = reportRequest(state.rows)
        const answer = await guard.run(signal => ask(request,totals,signal))
        const draft = draftFrom(state,answer)
        if (!draft) throw new Stopped('周报事实错误')
        message = new AIMessage(draft.replace(/^# .*$/m,() => '# ' + skill.title))
      } else {
        const checked = authorize(guard.session,action)
        if (typeof checked === 'string' || !guard.allowed.includes(checked.name)) throw new Stopped('denied')
        if (checked.name === 'getTicket' && !pending(state)?.includes(checked.args.id)) {
          throw new Stopped('多余详情请求')
        }
        message = new AIMessage({content:'',tool_calls:[{type:'tool_call',id:randomUUID(),
          name:checked.name,args:checked.args}]})
      }
      return {generations:[{text:message.text,message}]}
    }
  }

  async function invoke(action:Action) {
    const result = await guard.execute(action,read)
    const problem = observe(state,result)
    if (problem) throw new Stopped(problem)
    return JSON.stringify(result)
  }
  const tools = [
    tool(async ({project}) => invoke({name:'listTickets',args:{project}}),{
      name:'listTickets',description:'列出项目本周工单',schema:z.strictObject({project:z.string()})
    }),
    tool(async ({project,id}) => invoke({name:'getTicket',args:{project,id}}),{
      name:'getTicket',description:'按完整工单编号查详情',schema:z.strictObject({project:z.string(),id:z.string()})
    })
  ].filter(t => skill.allowed.some(name => name === t.name))
  const control = createMiddleware({
    name:'PayControl',
    wrapModelCall:async (request,handler) => {
      steps.push('model ' + guard.next())
      return handler(request)
    },
    wrapToolCall:async (request,handler) => {
      guard.check()
      steps.push('tool ' + request.toolCall.name)
      try {
        return await handler(request)
      } catch (error) {
        // 宿主已经决定停止，不能让框架把故障当成下一轮的普通观察。
        if (ToolInvocationError.isInstance(error) && error.toolError instanceof Stopped) throw error.toolError
        throw error
      }
    }
  })
  try {
    if (!skill.allowed.includes('listTickets')) return end('未获准读取列表')
    const agent = createAgent({model:new LocalModel({}),tools,middleware:[control]})
    const result = await agent.invoke({messages:[{role:'user',content:'本周周报'}]},{recursionLimit:30})
    const last = result.messages.at(-1)
    if (!last || !last.text.startsWith('# ')) throw Error('框架没有返回私稿')
    return end('完成',last.text)
  } catch (error) {
    let cause = error
    while (MiddlewareError.isInstance(cause)) cause = cause.cause
    if (cause instanceof Stopped) return end(cause.message)
    throw error
  } finally { guard.close() }
}
