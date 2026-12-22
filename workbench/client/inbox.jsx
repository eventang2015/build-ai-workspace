import {Readings} from './readings.jsx'
import {useEffect,useState} from 'react'
import {Contents} from './edition.jsx'

export function Inbox({session,id,request,published}) {
  const [result,set]=useState()
  const [error,fail]=useState('')
  useEffect(()=>{
    if(id && !/^[0-9a-f-]{36}$/.test(id)) {fail('链接格式错误');return}
    request(session,id?(published?'copies/':'deliveries/')+id:'deliveries').then(set,e=>fail(e.message))
  },[id,session,request])
  return <main className="shell inbox">
    <h1>收件箱</h1>
    <div className="actions">
      {id&&<a href="#receive/">全部回执</a>}
      {['林','陈','访客'].includes(session.user)&&<a href="#">返回工作台</a>}
    </div>
    {error?<p role="alert">{error}</p>:!result?<p>正在检查权限</p>:id?
      <Contents {...result} label="收到的周报"/>:<section>
        <h2>定向分享</h2>
        {!result.length?<p>尚未收到周报</p>:result.map(r=>
          <p key={r.id}><a href={'#receive/'+r.id}>PAY 周报 v{r.version} · {r.id}</a></p>)}
      </section>}
    {document.documentElement.dataset.tenant&&result&&!error&&!published&&
      <Readings delivery={id} session={session} request={request}/>}
  </main>
}
