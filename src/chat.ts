import { gateway } from './gateway.ts'
import { createInterface } from 'node:readline/promises'
import { writeFileSync } from 'node:fs'
import { count, readTickets } from './report.ts'
import { chat, type Message } from './model.ts'
import { pack, type Counter, type Turn } from './budget.ts'
import { properties } from './tokenizer.ts'
import { selectModel, build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'

type Session = { user: string, topic: string }
type Dialog = { history: Message[], focus?: string }
const system: Message = { role: 'system', content: '只根据对话中的工单回答，缺少依据时说未知。' }
const facts = count(readTickets(new URL('../lessons/000/pay.json', import.meta.url)))

function key(s: Session) {
  if (!s.user.trim() || !s.topic.trim()) throw Error('需要教学账号和会话编号')
  return JSON.stringify([s.user,s.topic])
}

export class Conversations {
  private dialogs = new Map<string, Dialog>()

  clear(s: Session) {
    this.dialogs.delete(key(s))
  }

  async ask(session: Session, intent: 'blocked' | 'owner', send = chat,
    budget?: { window: number, measure?: Counter }) {
    const k = key(session)
    const previous: Dialog = this.dialogs.get(k) ?? { history: [] }
    this.dialogs.set(k, previous)
    const question = intent === 'blocked'
      ? '哪张工单阻塞？已核数据：' + JSON.stringify(facts)
      : '谁负责交样？'
    const user: Message = { role: 'user', content: question }
    let messages = [system, ...previous.history, user]
    let dropped = 0
    if (budget) {
      if (intent === 'owner' && previous.focus) user.content += '（当前工单 ' + previous.focus + '）'
      const history: Turn['history'] = []
      for (let i = 0; i < previous.history.length; i += 2) {
        history.push([previous.history[i], previous.history[i+1]])
      }
      const plan = await pack({system, history, question:user},budget.window,128,budget.measure)
      if (!plan.messages) throw Error(plan.error)
      if (previous !== this.dialogs.get(k)) throw Error('会话已变化，丢弃旧请求')
      messages = plan.messages
      dropped = plan.dropped
    }
    const start = performance.now()
    const raw = await send(messages)
    if (previous !== this.dialogs.get(k)) throw Error('会话已变化，丢弃旧回答')
    const focus = intent === 'blocked' ? (facts.blocked.length === 1 ? facts.blocked[0] : undefined) : previous.focus
    // 当前样本只有一张阻塞单，没有任何交样责任记录。
    const delivery = intent === 'blocked'
      ? '阻塞工单为 ' + facts.blocked.join('、')
      : focus ? focus + ' 的交样负责人未知，请补交分工记录。' : '请先指定工单。'
    const assistant: Message = { role: 'assistant', content: delivery }
    const history = messages.slice(1).concat(assistant)
    this.dialogs.set(k, { focus, history })
    return { session, messages, dropped, raw, delivery, elapsedMs: Math.round(performance.now() - start) }
  }
}

async function run() {
  const card = selectModel()
  await withModel(card, async readyMs => {
    const dialogs = new Conversations()
    const { window } = await properties()
    const rows = []
    let session = { user: 'A', topic: '1' }
    const terminal = process.argv.includes('--interactive')
      ? createInterface({ input: process.stdin, output: process.stdout }) : undefined
    const demo = ['blocked','owner','use A 2','owner','use B 1','owner','use A 1','clear','owner','quit']
    try {
      for (;;) {
        const line = terminal ? await terminal.question('blocked / owner / use 账号 会话 / clear / quit > ') : demo.shift()!
        const [action, user, topic] = line.trim().split(/\s+/)
        if (action === 'quit') break
        if (action === 'use' && user && topic) {
          session = { user, topic }
        } else if (action === 'clear') {
          dialogs.clear(session)
          console.log('当前对话已清空', session)
        } else if (action === 'blocked' || action === 'owner') {
          const {invoke,logs}=gateway({kind:'chat',scope:'sample',policy:'adaptive',
            tokens:window,attempts:2},()=>key(session))
          const result=await dialogs.ask(session,action,async messages=>(await invoke(messages,{})).content,{window})
          const row={...result,routing:logs}
          console.log(JSON.stringify(row, null, 2))
          if (!terminal) rows.push(row)
        } else console.log('请使用菜单中的命令')
      }
    } finally {
      terminal?.close()
    }
    if (!terminal) writeFileSync('.local/chat.json',
      JSON.stringify({ card, build, readyMs, window, version: 'chat-v3', demo: 'A1 → A2 → B1 → 清空 A1', rows }, null, 2))
  })
}

if (import.meta.main) await run()
