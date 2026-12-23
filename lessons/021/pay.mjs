import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { localReader } from '../../src/tools.ts'
import { weekly } from '../../src/loop.ts'

const read = localReader()
await withModel(selectModel(), async () => {
  // 只给本次任务开放列表。模型可以提议查详情，程序必须拒绝。
  const limited = await weekly('agent', read, undefined, { allowed:['listTickets'] })
  console.log('仅列表', limited.stop, limited.events)
  if (limited.markdown || limited.stop !== 'denied') throw Error('请核对停止位置')

  if (limited.events.length !== 1 || !limited.events[0].includes('listTickets')) throw Error('越界读取')
  const report = await weekly('agent', read)
  if (!report.markdown) throw Error(report.stop)
  console.log('开放详情', report.events)
  console.log(report.markdown)
  console.log('权限对照通过')
})
