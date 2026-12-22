import { events } from '../src/progress.ts'
import { InvalidRequest } from '../src/errors.ts'

export function stream(db,token,req,res,connections) {
  const id=req.params.id
  const cursor=req.headers['last-event-id']??'0'
  if(!/^(0|[1-9][0-9]*)$/.test(cursor)) throw new InvalidRequest('进度编号无效')
  let after=Number(cursor)
  const initial=events(db,token,id,after)
  const ended=db.prepare('SELECT state FROM tasks_weekly WHERE id=?').get(id).state!=='running'
  res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform'})
  res.flushHeaders()
  let timer
  function stop() {
    clearInterval(timer)
    connections.delete(stop)
    if(!res.writableEnded && !res.destroyed) res.end()
  }
  function send(rows) {
    for(const row of rows) {
      res.write('id: '+row.seq+'\ndata: '+JSON.stringify(row)+'\n\n')
      after=row.seq
      if(['ready','failed','cancelled'].includes(row.step)) return stop()
    }
  }
  connections.add(stop)
  res.once('close',stop)
  if(ended && !initial.length) return stop()
  timer=setInterval(()=>{
    try { send(events(db,token,id,after)) }
    catch(error) {
      console.error('进度连接已关闭',error.message)
      stop()
    }
  },120)
  send(initial)
}
