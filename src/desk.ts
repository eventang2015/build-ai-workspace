import { parseArgs } from 'node:util'
import { selectModel } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { parseTask, runTask } from './workspace.ts'
import { serveDesk } from './web.ts'

async function main() {
  const {values} = parseArgs({options:{
    web:{type:'boolean'}, sample:{type:'string',default:'pay'},
    ticket:{type:'string'}, disconnect:{type:'boolean'}
  }})
  const task = parseTask({kind:values.ticket === undefined ? 'draft' : 'detail',
    sample:values.sample,id:values.ticket,disconnect:values.disconnect})
  if (values.web) {
    await withModel(selectModel(),async () => {
      const site = await serveDesk()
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
    })
    return
  }
  const result = task.kind === 'detail' || task.disconnect ? await runTask(task)
    : await withModel(selectModel(),() => runTask(task))
  console.log(result.markdown ?? JSON.stringify(result.data,null,2))
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
