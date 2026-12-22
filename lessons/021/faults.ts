import { Temporary } from '../../src/harness.ts'
import { weekly, type Generate } from '../../src/loop.ts'
import { localReader, type ReadTool } from '../../src/tools.ts'

const read = localReader()
const repeat:Generate = async () => '{"name":"listTickets","args":{"project":"PAY"}}'
const answer:Generate = async () => '{"done":2,"blocked":["PAY-103"]}'

export async function faults() {
  const cases = []
  for (const id of ['hang','retry','repeat','cancel','denied','permanent','retry-hang']) {
    let reads = 0
    const controller = new AbortController()
    const tool:ReadTool = async (action,signal) => {
      reads++
      if (id === 'permanent') throw Error('不可重试')
      if (id === 'cancel') controller.abort()
      if ((id === 'retry' || id === 'retry-hang') && reads === 1) throw new Temporary('暂时不可用')
      if (id === 'hang' || id === 'retry-hang') return new Promise(() => {})
      return read(action,signal)
    }
    const start = performance.now()
    const result = await weekly(id === 'repeat' ? 'agent' : 'fixed',tool,id === 'repeat' ? repeat : answer,{
      signal:controller.signal,timeoutMs:id.endsWith('hang') ? 50 : 2000,
      allowed:id === 'denied' ? [] : undefined
    })
    cases.push({id,reads,ms:Math.round(performance.now()-start),...result})
  }
  return cases
}
