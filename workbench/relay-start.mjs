import { fork } from 'node:child_process'

export function launchRelay(file,target,mode='loop') {
  const child=fork(new URL('./relay.mjs',import.meta.url),[file,target,mode])
  let outcome
  child.once('message',data=>{outcome=data})
  const done=new Promise(resolve=>{
    child.once('error',()=>resolve(-1))
    child.once('exit',code=>{
      if(code!==0) console.error('发件箱进程异常退出，待投递事件留在原库')
      resolve(code)
    })
  })
  return {close:async()=>{
    if(mode==='loop'&&child.connected) child.send('stop')
    const code=await done
    if(code!==0||!outcome) throw Error('发件箱尚未处理完毕')
    return outcome
  }}
}
