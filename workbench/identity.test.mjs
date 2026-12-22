import { openTeam,login,logout,sessionUser,LoginRequired } from '../src/team.ts'
import { configured,localIdentity } from './identity.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'

test('065 改用本地账号后旧入口失效，新会话可退出，企业绑定不能改名',async t=>{
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  const old=login(db,{handle:'author'})
  assert.equal(configured(db),false)
  const access=await localIdentity(db,'north')
  assert.equal(configured(db),true)
  assert.throws(()=>login(db,{handle:'author'}),LoginRequired)
  assert.throws(()=>sessionUser(db,old.token),LoginRequired)
  const req={body:{handle:'author',password:access.codes.get('author')},query:{}}
  await assert.rejects(access.signIn({...req,body:{handle:'author'}}),LoginRequired)
  await assert.rejects(access.signIn({...req,query:{handle:'author'}}),LoginRequired)
  await assert.rejects(access.signIn({...req,body:{...req.body,tenant:'south'}}),LoginRequired)
  const current=await access.signIn(req)
  assert.equal(current.tenant,'north')
  assert.equal(sessionUser(db,current.token),'林')
  logout(db,current.token)
  assert.throws(()=>sessionUser(db,current.token),LoginRequired)
  await assert.rejects(localIdentity(db,'south'),/属于另一家企业/)
  assert.equal(db.prepare('SELECT tenant FROM tenant_identity').get().tenant,'north')
  assert.equal(db.prepare('SELECT count(DISTINCT salt) n FROM credentials').get().n,3)
})

test('065 轮换后原口令和原会话失效，错误输入不创建会话',async t=>{
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  const first=await localIdentity(db,'north')
  const loginWith=(service,secret)=>service.signIn({body:{handle:'member',password:secret},query:{}})
  const before=first.codes.get('member')
  const {token}=await loginWith(first,before)
  const second=await localIdentity(db,'north')
  assert.throws(()=>sessionUser(db,token),LoginRequired)
  await assert.rejects(loginWith(second,before),LoginRequired)
  await assert.rejects(loginWith(first,second.codes.get('member')),LoginRequired)
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,0)
  assert.equal((await loginWith(second,second.codes.get('member'))).user,'陈')
})
