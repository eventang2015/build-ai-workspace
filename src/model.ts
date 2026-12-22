export const endpoint = 'http://127.0.0.1:18081/v1/chat/completions'

export type Message = { role: 'system' | 'user' | 'assistant', content: string }

export async function qwen(input: string, timeoutMs = 60_000, send = fetch) {
  return chat([{ role: 'user', content: input }], timeoutMs, send)
}

export async function chat(messages: Message[], timeoutMs = 60_000, send = fetch): Promise<string> {
  try {
    const response = await send(endpoint, {
      method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'qwen-local', messages,
        temperature: 0, max_tokens: 128
      }),
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (!response.ok) throw Error('HTTP ' + response.status)
    const result = await response.json()
    const content = result?.choices?.[0]?.message?.content
    if (typeof content !== 'string' || !content.trim()) throw Error('响应缺少正文')
    return content
  } catch (error) {
    const reason = error instanceof Error && error.name === 'TimeoutError'
      ? '请求超时 ' + timeoutMs + ' ms'
      : error instanceof Error ? error.message : String(error)
    throw Error(`本机 Qwen 请求失败（${endpoint}）。请检查服务、端口和超时。原因：${reason}`)
  }
}

export const mock = {
  ok: '完成数：2\n阻塞编号：PAY-103\n说明：还有工单需要协调。',
  wrong: '完成数：3\n阻塞编号：PAY-103\n说明：已全部完成。',
  missing: '完成数：2\n阻塞编号：无\n说明：一切顺利。'
}
