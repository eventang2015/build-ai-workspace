// 只处理本服务发出的一行 JSON 事件。保留跨网络分块的剩余文本。
export async function subscribe(session,id,after,signal,onEvent) {
  const res=await fetch('/api/jobs/'+id+'/events',{signal,headers:{
    Authorization:'Bearer '+session.token,'Last-Event-ID':String(after)
  }})
  if(!res.ok || !res.headers.get('Content-Type')?.startsWith('text/event-stream'))
    throw Error('无法订阅本次进度')
  return consume(res.body,after,onEvent)
}

export async function consume(body,after,onEvent) {
  let buffer=''
  for await(const part of body.pipeThrough(new TextDecoderStream())) {
    buffer+=part
    let boundary
    while((boundary=buffer.indexOf('\n\n'))!==-1) {
      const frame=buffer.slice(0,boundary)
      buffer=buffer.slice(boundary+2)
      const match=/^id: (\d+)\ndata: (.+)$/.exec(frame)
      if(!match) throw Error('进度格式错误')
      const event=JSON.parse(match[2])
      if(event.seq!==Number(match[1])) throw Error('编号不符')
      if(event.seq<=after) continue
      if(event.seq!==after+1) throw Error('进度不连续，请重连')
      after=event.seq
      onEvent(event)
      if(['ready','failed','cancelled'].includes(event.step)) return event.step
    }
  }
  throw Error('进度连接中断，请重连')
}
