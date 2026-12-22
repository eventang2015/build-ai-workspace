import { randomBytes,scrypt,timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import passport from 'passport'
import { Strategy } from 'passport-local'
import { transaction } from '../src/snapshot.ts'
import { issueSession,LoginRequired } from '../src/team.ts'

const derive=promisify(scrypt)
const cost={N:2**17,r:8,p:1,maxmem:192*1024*1024}
const hash=(secret,salt)=>derive(secret,salt,32,cost)
export const tenants=Object.freeze({north:'北辰',south:'南风'})

export function configured(db) {
  return !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='tenant_identity'").get()
}

// 仅用于相互独立的虚构练习企业。每次显式启动时发放新的临时口令。
export async function localIdentity(db,tenant) {
  if(!Object.hasOwn(tenants,tenant)) throw Error('企业配置无效')
  if(configured(db)&&db.prepare('SELECT tenant FROM tenant_identity WHERE id=1').get()?.tenant!==tenant)
    throw Error('本库属于另一家企业')
  const records=[]
  const codes=new Map()
  for(const {handle} of db.prepare('SELECT handle FROM accounts ORDER BY handle').all()) {
    const password=randomBytes(18).toString('base64url')
    const salt=randomBytes(16)
    records.push([handle,salt,await hash(password,salt)])
    codes.set(handle,password)
  }
  const epoch=randomBytes(16).toString('hex')
  transaction(db,()=>{
    db.exec(`CREATE TABLE IF NOT EXISTS tenant_identity(
      id INTEGER PRIMARY KEY CHECK(id=1),tenant TEXT NOT NULL,epoch TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS credentials(
      handle TEXT PRIMARY KEY REFERENCES accounts(handle),salt BLOB NOT NULL,verifier BLOB NOT NULL
    ) STRICT`)
    const before=db.prepare('SELECT tenant FROM tenant_identity').get()
    if(before && before.tenant!==tenant) throw Error('本库属于另一家企业')
    db.prepare('INSERT INTO tenant_identity VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET epoch=excluded.epoch')
      .run(tenant,epoch)
    const put=db.prepare(`INSERT INTO credentials VALUES(?,?,?)
      ON CONFLICT(handle) DO UPDATE SET salt=excluded.salt,verifier=excluded.verifier`)
    for(const row of records) put.run(...row)
    // 本次启动不接受此前的一键登录或上次运行的会话。
    db.exec('DELETE FROM sessions')
  })
  const auth=new passport.Authenticator()
  const empty={salt:randomBytes(16),verifier:randomBytes(32)}
  const verify=async(handle,secret)=>{
    const row=db.prepare('SELECT salt,verifier FROM credentials WHERE handle=?').get(handle)
    const {salt,verifier}=row??empty
    const actual=await hash(secret,salt)
    return timingSafeEqual(actual,verifier)&&row?{handle}:false
  }
  auth.use(new Strategy({usernameField:'handle'},(handle,secret,done)=>{
    verify(handle,secret).then(user=>done(null,user),done)
  }))
  let running=false
  async function signIn(req) {
    const body=req.body
    if(!body||typeof body!=='object'||Object.keys(body).sort().join()!=='handle,password'||
       Object.keys(req.query).length||typeof body.handle!=='string'||!/^[a-z0-9-]{1,40}$/.test(body.handle)||
       typeof body.password!=='string'||!body.password.length||body.password.length>128||running)
      throw new LoginRequired()
    running=true
    try {
      const account=await new Promise((resolve,reject)=>{
        auth.authenticate('local',{session:false},(error,user)=>error?reject(error):resolve(user))(req,req.res,reject)
      })
      if(!account) throw new LoginRequired()
      return transaction(db,()=>{
        if(db.prepare('SELECT epoch FROM tenant_identity WHERE id=1 AND tenant=?').get(tenant)?.epoch!==epoch)
          throw new LoginRequired()
        return {...issueSession(db,account.handle),tenant}
      })
    } finally {running=false}
  }
  return {signIn,codes}
}
