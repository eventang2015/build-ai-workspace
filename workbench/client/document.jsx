import { useEffect,useState } from 'react'
import { Contents } from './edition.jsx'

export function Document({request,session,link}) {
  const [view,update]=useState()
  const [problem,report]=useState('')
  const [busy,wait]=useState(false)
  const read=async()=>{
    wait(true)
    report('')
    update(undefined)
    try {
      if(!/^#document\/[0-9a-f-]{36}\/[1-9][0-9]*$/.test(link)) throw Error('无效阅读链接')
      update(await request(session,'documents/'+link.slice(10)))
    } catch(e) {report(e.message)}
    finally { wait(false) }
  }
  useEffect(()=>{read()},[])
  return <main className="shell inbox">
    <div className="intro"><h1>只读周报</h1>
      <div className="actions"><a href="#">返回工作台</a><button disabled={busy} onClick={read}>重新核对权限</button></div>
    </div>
    {problem&&<p role="alert">{problem}</p>}
    {view&&<Contents {...view} label="已授权的只读正文"/>}
  </main>
}
