import { createInterface } from 'node:readline'
import { selectModel } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { openIndexed } from './indexed.ts'
import { openPreferences, type Subject } from './preferences.ts'
import { formatSession, propose, summarize } from './format.ts'
import { personalized } from './personalized.ts'

export async function start(user='林',forgetOnly=false) {
  const scope:Subject={user,project:'PAY'}
  const db=openPreferences()
  try {
    const session=formatSession(db,scope)
    if (forgetOnly) {
      session.requestForget()
      console.log(scope,session.view(),'清除本人在本项目的顺序与详略。输入确认执行，其他输入取消。')
      const lines=createInterface({input:process.stdin,crlfDelay:Infinity})
      try {
        for await (const line of lines) {
          console.log(session.decide(line.trim()==='确认'),session.view())
          break
        }
      } finally {lines.close()}
      return
    }
    await withModel(selectModel(),async()=>{
      const index=await openIndexed()
      try {
        console.log(scope,'输入格式要求，或输入 查看、确认、拒绝、生成、退出')
        console.log(session.view())
        const lines=createInterface({input:process.stdin,crlfDelay:Infinity})
        try {
          for await (const line of lines) {
            const text=line.trim()
            if (!text) continue
            if (text==='退出') break
            if (text==='确认' || text==='拒绝') {
              if (!session.view().candidate) console.log('没有待确认项')
              else console.log(session.decide(text==='确认'))
            } else if (text==='生成') {
              if (session.view().candidate) console.log('请先确认或拒绝')
              else {
                const detail=session.take()
                const report=await personalized(db,scope,index.run)
                console.log(detail,detail==='摘要'?summarize(report.markdown):report.markdown)
              }
            } else if (text!=='查看') {
              if (session.view().candidate) console.log('请先确认或拒绝上一项')
              else {
                const answer=await propose(text)
                console.log('原答',answer.content)
                console.log(session.offer(text,answer.finish==='stop'?answer.content:''))
              }
            }
            console.log(session.view())
          }
        } finally {lines.close()}
      } finally {await index.close()}
    })
  } finally {db.close()}
}

if (import.meta.main) {
  const [user,option,...extra]=process.argv.slice(2)
  if (extra.length || (option!==undefined && option!=='--forget')) throw Error('请指定成员和可选的 --forget')
  await start(user,option==='--forget')
}
