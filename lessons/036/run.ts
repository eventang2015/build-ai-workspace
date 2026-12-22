import { writeFileSync } from 'node:fs'
import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { openIndexed } from '../../src/indexed.ts'
import { personalized } from '../../src/personalized.ts'
import { openPreferences, resolveOrder, saveOrder } from '../../src/preferences.ts'

const [action,user,project,value,confirmation,...rest] = process.argv.slice(2)
const scope={user,project}
const db=openPreferences()
try {
  if (action==='save' && !rest.length) {
    saveOrder(db,scope,value,confirmation)
    console.log(scope,resolveOrder(db,scope))
  } else if (action==='show' && value===undefined) {
    console.log(scope,resolveOrder(db,scope))
  } else if ((action==='once' || action==='compare') && user===undefined) {
    const lin={user:'林',project:'PAY'}
    const steps = action==='once' ? [{scope:lin,once:'risk'},{scope:lin,once:undefined}] : [
      {scope:lin,once:undefined},
      {scope:{user:'陈',project:'PAY'},once:undefined},
      {scope:{user:'林',project:'OPS'},once:undefined},
      {scope:lin,once:'total'}
    ]
    await withModel(selectModel(),async readyMs=>{
      const session = await openIndexed()
      try {
        const reports=[]
        for (const {scope,once} of steps) {
          const start=performance.now()
          const report=await personalized(db,scope,session.run,once)
          const ms=Math.round(performance.now()-start)
          console.log(scope,report.from,report.first,ms+' ms\n'+report.markdown)
          reports.push({...report,ms})
        }
        writeFileSync('.local/order-'+action+'.json',JSON.stringify({readyMs,reports},null,2))
      } finally { await session.close() }
    })
  } else throw Error('请使用 once、compare、show 用户 项目 或 save 用户 项目 risk|total 确认')
} finally { db.close() }
