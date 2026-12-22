import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam,login } from '../src/team.ts'
import { fingerprint,openVectors } from '../src/vector.ts'
import { recipients,teamUpload,initSharing } from '../src/sharing.ts'
import { upload,original,catalog,prepareFiles } from '../src/selection.ts'
import { InvalidRequest,ReportDenied } from '../src/errors.ts'

const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(i===0))})
const item={file:'store.md',project:'PAY',base64:Buffer.from('门店复查任务 S59。').toString('base64')}

test('052 私有为默认，明示共享仅对本次新文件生效，失败文件和旧件不开放',async t=>{
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  await prepareFiles(db,encode)
  initSharing(db)
  const {token}=login(db,{handle:'author'})
  const priv=await upload(db,token,item,encode)
  await assert.rejects(teamUpload(db,token,item,encode),InvalidRequest)
  const body={...item,recipients}
  await assert.rejects(teamUpload(db,login(db,{handle:'member'}).token,body,encode),ReportDenied)
  await assert.rejects(teamUpload(db,token,{...body,recipients:['访客']},encode),InvalidRequest)
  const shared=await teamUpload(db,token,body,encode)
  const broken=await teamUpload(db,token,{...body,base64:'/w=='},encode)
  assert.equal(broken.state,'解析失败')
  for(const user of recipients) {
    const who={project:'PAY',user}
    assert.throws(()=>original(db,who,priv.id),ReportDenied)
    assert.ok(!catalog(db,who).some(r=>r.id===broken.id))
    assert.match(original(db,who,shared.id).pages[0].body,/S59/)
  }
})

test('052 上传前后成员变化不能留下部分授权',async t=>{
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  await prepareFiles(db,encode)
  initSharing(db)
  const {token}=login(db,{handle:'author'})
  await assert.rejects(teamUpload(db,token,{...item,recipients},async()=>{
    db.exec("DELETE FROM memberships WHERE user='赵' AND project='PAY'")
    return encode()
  }),ReportDenied)
  assert.equal(db.prepare("SELECT count(*) n FROM evidence_access WHERE source LIKE 'U%' AND user<>'林'").get()?.n,0)
})
