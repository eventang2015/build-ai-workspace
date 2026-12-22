import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { mkdirSync, mkdtempSync,readFileSync } from 'node:fs'

export async function localSite(prefix,entry='./instance.mjs') {
  mkdirSync('.local',{recursive:true})
  const dir=mkdtempSync('.local/'+prefix+'-')
  const database=join(dir,'product.sqlite')
  const read=path=>JSON.parse(readFileSync(path,'utf8'))
  const errors=[],blocked=[]
  const guard=createServer((_req,res)=>{blocked.push('http');res.writeHead(403);res.end()})
  guard.on('connect',(req,socket)=>{
    blocked.push(req.url==='offline.invalid:443'?'probe':'https')
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
  })
  guard.listen(0,'127.0.0.1')
  await once(guard,'listening')
  const proxy='http://127.0.0.1:'+guard.address().port
  const env={...process.env,HTTP_PROXY:proxy,HTTPS_PROXY:proxy,ALL_PROXY:proxy,
    NO_PROXY:'localhost,127.0.0.1',NODE_USE_ENV_PROXY:'1'}

  async function instance(phase,work) {
    const file=join(dir,phase+'.json')
    const child=fork(new URL(entry,import.meta.url),[database,file],{
      env,execArgv:['--use-env-proxy'],windowsHide:true
    })
    const exit=once(child,'exit')
    try {
      const [{origin}]=await Promise.race([once(child,'message'),exit.then(()=>{throw Error('工作台启动失败')})])
      const health=await fetch(origin+'/api/health')
      assert.deepEqual(await health.json(),{status:'ok',storage:'sqlite'})
      await work(origin)
    } finally {
      if(child.connected) child.send('close')
      const [code]=await exit
      assert.equal(code,0)
    }
    return read(file)
  }

  async function client(browser,origin,user,href='') {
    const page=await browser.newPage({viewport:{width:1310,height:940}})
    page.setDefaultTimeout(120000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',route=>{
      if(route.request().url().startsWith(origin+'/')) return route.continue()
      errors.push('出现非工作台请求')
      return route.abort()
    })
    await page.goto(origin+'/'+href)
    const button=name=>page.getByRole('button',{name,exact:typeof name==='string'})
    if(!['林','陈','访客'].includes(user)) await page.locator('summary').click()
    const response=page.waitForResponse(r=>r.url().endsWith('/api/login'))
    await button(new RegExp('^'+user)).click()
    const {token}=await (await response).json()
    const api=async(path,status=200)=>{
      const result=await fetch(origin+'/api/'+path,{headers:{Authorization:'Bearer '+token}})
      assert.equal(result.status,status)
      return result.json()
    }
    const post=async(path,body,status=201,key)=>{
      const result=await fetch(origin+'/api/'+path,{method:'POST',headers:{
        Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json',
        ...(key?{'Idempotency-Key':key}:{})
      },body:JSON.stringify(body)})
      const value=await result.json()
      assert.equal(result.status,status,JSON.stringify(value))
      return value
    }
    return {page,button,api,post}
  }
  return {dir,database,errors,blocked,guard,instance,client}
}
