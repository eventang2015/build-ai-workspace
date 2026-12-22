import assert from 'node:assert/strict'
import { endpoint, type Message } from './model.ts'

export async function request(path: '/tokenize' | '/detokenize' | '/props' | '/apply-template' | '/v1/chat/completions', body?: object) {
  const response = await fetch(new URL(path, endpoint), {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(60000),
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  })
  if (!response.ok) throw Error(path + ' HTTP ' + response.status)
  return response.json()
}

export async function encode(content: string, parseSpecial: boolean): Promise<number[]> {
  const { tokens } = await request('/tokenize', { content, add_special: false, parse_special: parseSpecial })
  assert.ok(Array.isArray(tokens) && tokens.every(Number.isInteger))
  return tokens
}

export async function measureChat(messages: Message[]) {
  const { prompt } = await request('/apply-template', { messages, add_generation_prompt: true })
  assert.equal(typeof prompt, 'string')
  return (await encode(prompt, true)).length
}

export async function properties() {
  const props = await request('/props')
  const window: number = props.default_generation_settings?.n_ctx
  assert.ok(Number.isSafeInteger(window) && window > 0, '运行器未报告窗口')
  const template: string = props.chat_template
  assert.equal(typeof template, 'string')
  return { window, template }
}
