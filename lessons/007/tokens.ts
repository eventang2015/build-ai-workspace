import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { build, selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { endpoint } from '../../src/model.ts'
import { prompt, readTickets } from '../../src/report.ts'

export const samples = ['阻塞', 'PAY-103', ' PAY-103', '{"id":"PAY-103","status":"阻塞"}']
export function sizes(text: string) {
  return { bytes: Buffer.byteLength(text, 'utf8'), codePoints: [...text].length }
}

async function request(path: string, body?: object) {
  const response = await fetch(new URL(path, endpoint), {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(60000),
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  })
  if (!response.ok) throw Error(path + ' HTTP ' + response.status)
  return response.json()
}

async function encode(content: string, parseSpecial: boolean): Promise<number[]> {
  const { tokens } = await request('/tokenize', { content, add_special: false, parse_special: parseSpecial })
  assert.ok(Array.isArray(tokens) && tokens.every(Number.isInteger))
  return tokens
}

async function measure(content: string) {
  const raw = await encode(content, false)
  const decoded = await request('/detokenize', { tokens: raw })
  assert.equal(decoded.content, content, '裸文本往返不一致')
  const messages = [{ role: 'user', content }]
  const { prompt: rendered } = await request('/apply-template', { messages, add_generation_prompt: true })
  assert.equal(typeof rendered, 'string')
  const chat = await encode(rendered, true)
  const plain = await encode(rendered, false)
  const payload = { model: 'qwen-local', messages, temperature: 0, max_tokens: 1 }
  const response = await request('/v1/chat/completions', payload)
  const billed = response.usage?.prompt_tokens
  assert.equal(chat.length, billed, '模板分词和实际请求用量不同')
  return { content, ...sizes(content), raw, rawCount: raw.length, rendered, chat,
    chatCount: chat.length, extra: chat.length - raw.length, plainCount: plain.length,
    transportBytes: Buffer.byteLength(JSON.stringify(payload)), promptTokens: billed,
    completionTokens: response.usage.completion_tokens }
}

export async function experiment() {
  const card = selectModel()
  return withModel(card, async (readyMs) => {
    const start = performance.now()
    const props = await request('/props')
    const template = createHash('sha256').update(props.chat_template).digest('hex')
    const markers = []
    for (const text of ['<|im_start|>', '<|im_end|>']) {
      markers.push({ text, special: await encode(text, true), ordinary: await encode(text, false) })
    }
    const rows = []
    for (const sample of [...samples, prompt(readTickets('lessons/000/pay.json')), '回访 CS-7']) {
      rows.push(await measure(sample))
    }
    return { card, build, template, markers, rows, readyMs, elapsedMs: Math.round(performance.now() - start) }
  })
}

if (import.meta.main) {
  const results = await experiment()
  console.log(results.markers)
  for (const row of results.rows) {
    console.log(JSON.stringify(row.content), 'UTF-8 字节', row.bytes, '码点', row.codePoints,
      '裸编号', JSON.stringify(row.raw), '裸长度', row.rawCount, '模板后', row.chatCount,
      '实际提示用量', row.promptTokens, '不解析特殊标记', row.plainCount)
  }
  writeFileSync('.local/tokens.json', JSON.stringify(results, null, 2))
  console.log('记录 .local/tokens.json，实验耗时 ms', results.elapsedMs)
}
