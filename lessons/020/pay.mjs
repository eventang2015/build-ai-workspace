import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { localReader } from '../../src/tools.ts'
import { weekly } from '../../src/loop.ts'

const read = localReader()
await withModel(selectModel(), async () => {
  let baseline
  for (const mode of ['fixed', 'agent']) {
    const report = await weekly(mode, read)
    for (const step of report.trace) {
      if (step.raw) console.log(mode, step.raw, step.result?.status ?? report.stop)
    }
    if (!report.markdown) throw Error(report.stop)
    console.log(mode, '模型请求', report.calls)
    console.log(report.markdown)
    if (mode === 'fixed') baseline = report.markdown
    else if (report.markdown !== baseline) throw Error('两份私稿不同')
  }
  console.log('私稿一致')
})
