import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Conversations } from '../src/chat.ts'
import { chat, type Message } from '../src/model.ts'

const session = { user: 'A', topic: '1' }
const guess = async () => '王工'
test('下一轮发送已核对的回复，猜测的人名不进入交付或历史', async () => {
  const dialogs = new Conversations()
  await dialogs.ask(session, 'blocked', guess)
  const follow = await dialogs.ask(session, 'owner', guess)
  assert.deepEqual(follow.messages.map(m => m.role), ['system','user','assistant','user'])
  assert.match(follow.messages[2].content, /PAY-103/)
  assert.doesNotMatch(JSON.stringify(follow.messages), /王工/)
  assert.match(follow.delivery, /PAY-103.*未知/)
  assert.equal(follow.raw, '王工')
  assert.doesNotMatch(follow.delivery, /王工/)
})
test('新会话、同编号另一用户、清空后的请求均无旧内容', async () => {
  const dialogs = new Conversations()
  await dialogs.ask(session, 'blocked', guess)
  for (const s of [{user:'A',topic:'2'}, {user:'B',topic:'1'}]) {
    const row = await dialogs.ask(s, 'owner', guess)
    assert.equal(row.messages.length, 2)
    assert.doesNotMatch(JSON.stringify(row.messages), /PAY/)
  }
  dialogs.clear(session)
  assert.equal((await dialogs.ask(session, 'owner', guess)).messages.length, 2)
  assert.equal((await dialogs.ask({user:'B',topic:'1'}, 'owner', guess)).messages.length, 4)
})
test('清空时尚在生成的首轮不能恢复旧内容，失败请求也不写入', async () => {
  const dialogs = new Conversations()
  const pending = dialogs.ask(session, 'blocked', guess)
  dialogs.clear(session)
  await assert.rejects(pending, /会话已变化/)
  await assert.rejects(dialogs.ask(session, 'blocked', async () => { throw Error('停机') }), /停机/)
  assert.equal((await dialogs.ask(session, 'owner', guess)).delivery, '请先指定工单。')
})
test('迁移到客服，核对实际提交的三种角色和顺序', async () => {
  const messages: Message[] = [
    {role:'system',content:'按记录回答'},
    {role:'user',content:'哪张回访单？'},
    {role:'assistant',content:'CS-7'},
    {role:'user',content:'谁负责？'}
  ]
  await chat(messages, 1000, async (_url, options) => {
    assert.deepEqual(JSON.parse(String(options?.body)).messages, messages)
    return Response.json({ choices: [{ message: { content:'未知' } }] })
  })
})
