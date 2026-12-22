import { dispatch, demoSession, toolNames, type Action, type ReadTool, type Session } from './tools.ts'

export type Policy = {
  signal?:AbortSignal
  timeoutMs?:number
  session?:Session
  allowed?:readonly Action['name'][]
}
export class Temporary extends Error {}
export class Stopped extends Error {}
const limit = 5

export class Harness {
  readonly events:string[] = []
  readonly signal:AbortSignal
  readonly session:Session
  readonly allowed:readonly Action['name'][]
  private timer:ReturnType<typeof setTimeout>
  private deadline:number
  private cancel?:AbortSignal
  private round = 0
  private reads = 0

  constructor(policy:Policy) {
    const ms = policy.timeoutMs ?? 120_000
    if (!Number.isSafeInteger(ms) || ms <= 0 || ms > 600_000) throw Error('总时限应为 1 到 600000 毫秒')
    this.session = {...(policy.session ?? demoSession)}
    this.allowed = [...(policy.allowed ?? toolNames)]
    this.deadline = performance.now() + ms
    this.cancel = policy.signal
    const clock = new AbortController()
    this.signal = this.cancel ? AbortSignal.any([clock.signal,this.cancel]) : clock.signal
    this.timer = setTimeout(() => clock.abort(),ms)
  }

  close() { clearTimeout(this.timer) }

  check() {
    if (this.cancel?.aborted) throw new Stopped('已取消')
    if (this.signal.aborted || performance.now() >= this.deadline) throw new Stopped('总时限已到')
  }

  next() {
    this.check()
    if (this.round >= limit) throw new Stopped('五轮上限')
    return ++this.round
  }

  async run<T>(task:(signal:AbortSignal) => Promise<T>) {
    this.check()
    let interrupt:() => void
    const interrupted = new Promise<never>((_,reject) => {
      interrupt = () => reject(new Stopped('已中止'))
      this.signal.addEventListener('abort',interrupt,{once:true})
    })
    try {
      return await Promise.race([task(this.signal),interrupted])
    } finally {
      this.signal.removeEventListener('abort',interrupt!)
      this.check()
    }
  }

  async execute(proposal:unknown, read:ReadTool) {
    this.check()
    let exhausted = false
    const result = await this.run(() => dispatch(this.session,proposal,async action => {
      for (let attempt=1; ; attempt++) {
        this.check()
        if (this.reads >= limit) {
          exhausted = true
          throw new Stopped('读取上限')
        }
        this.reads++
        this.events.push(`轮${this.round} ${action.name} 尝试${attempt}`)
        try {
          return await read(action,this.signal)
        } catch (error) {
          if (!(error instanceof Temporary) || attempt >= 2) throw error
          this.check()
          this.events.push('临时故障，重试一次')
        }
      }
    },this.allowed))
    if (exhausted) throw new Stopped('读取上限')
    return result
  }
}
