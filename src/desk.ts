import { parseArgs } from 'node:util'
import { selectModel } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { parseTask, runTask } from './workspace.ts'
import { serveDesk } from './web.ts'
import { supplement } from './handoff.ts'
import passages from '../lessons/027/passages.json' with {type:'json'}

async function main() {
  const {values} = parseArgs({options:{
    web:{type:'boolean'}, indexed:{type:'boolean'}, sample:{type:'string',default:'pay'},
    ticket:{type:'string'}, disconnect:{type:'boolean'}, minutes:{type:'string'}
  }})
  const task = parseTask({kind:values.ticket === undefined ? 'draft' : 'detail',
    sample:values.sample,id:values.ticket,disconnect:values.disconnect})
  if (values.indexed && !values.web) throw Error('索引入口需配合 --web')
  if (values.minutes !== undefined) {
    const passage = passages.find(p => p.id === values.minutes)
    if (task.kind !== 'draft' || task.sample !== 'pay' || values.web || task.disconnect ||
        (!passage && values.minutes !== 'none')) throw Error('仅默认周报可选择 M1、M2 或 none')
    await withModel(selectModel(),async () => {
      const {markdown} = await runTask(task)
      if (!markdown) throw Error('未生成周报')
      const report = await supplement(markdown,passage)
      console.log('原答',report.raw,'不符字段',report.errors)
      console.log(report.markdown)
    })
    return
  }
  if (values.web) {
    await withModel(selectModel(),async () => {
      if (!values.indexed) return showSite(runTask)
      const { openIndexed } = await import('./indexed.ts')
      const session = await openIndexed()
      try { await showSite(session.run) } finally { await session.close() }
    })
    return
  }
  const result = task.kind === 'detail' || task.disconnect ? await runTask(task)
    : await withModel(selectModel(),() => runTask(task))
  console.log(result.markdown ?? JSON.stringify(result.data,null,2))
}

async function showSite(run:typeof runTask) {
  const site = await serveDesk(run)
  console.log('浏览器打开',site.origin,'按 Ctrl+C 停止本次服务')
  await new Promise<void>(resolve => {
    const stop = () => {
      process.off('SIGINT',stop)
      process.off('SIGTERM',stop)
      resolve()
    }
    process.once('SIGINT',stop)
    process.once('SIGTERM',stop)
  })
  await site.close()
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
