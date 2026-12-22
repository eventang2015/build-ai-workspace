import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync,writeFileSync } from 'node:fs'

// 通过真实交互入口发送两轮命令。等到下一次提示才输入，避免把下一行送到上一轮。
const child=spawn(process.execPath,['src/chat.ts','--interactive'],
  {windowsHide:true,stdio:['pipe','pipe','inherit']})
const exit=once(child,'close')
const marker='blocked / owner / use 账号 会话 / clear / quit > '
const commands=['blocked','owner','quit']
const chunks=[]
let buffer=''
child.stdout.setEncoding('utf8')
for await(const part of child.stdout) {
  buffer+=part
  if(!buffer.endsWith(marker)) continue
  if(chunks.length>=commands.length) {
    child.stdin.end('quit\n')
    throw Error('出现额外提问')
  }
  child.stdin.write(commands[chunks.length]+'\n')
  chunks.push(buffer.slice(0,-marker.length))
  buffer=''
}
assert.deepEqual(await exit,[0,null])
assert.equal(chunks.length,3)
const rows=chunks.slice(1).map(chunk=>{
  const row=JSON.parse(chunk)
  assert.equal(row.routing.length,1)
  const [route]=row.routing
  assert.ok(route.kind==='chat'&&route.policy==='adaptive'&&route.status==='complete')
  assert.ok(route.input===route.measured&&route.output>0&&!route.simulated)
  return {raw:row.raw,delivery:row.delivery,route}
})
assert.equal(rows[0].delivery,'阻塞工单为 PAY-103')
assert.equal(rows[1].delivery,'PAY-103 的交样负责人未知，请补交分工记录。')
mkdirSync('.local',{recursive:true})
writeFileSync('.local/dialog.json',JSON.stringify(rows,null,2))
console.log('DIALOG PASS',rows.length,rows.map(r=>r.route.profile).join(','))
