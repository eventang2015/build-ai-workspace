const byId = id => document.getElementById(id)
const sample = byId('sample'), make = byId('make'), list = byId('list')
const evidence = byId('evidence'), draft = byId('draft'), feedback = byId('feedback')
const copy = byId('copy'), disconnect = byId('disconnect')
let busy = false

function pending(on) {
  busy = on
  for (const item of [make,sample,disconnect,...list.querySelectorAll('button')]) item.disabled = on
  copy.disabled = on || !draft.textContent
}
function reset(message = '') {
  draft.textContent = ''
  draft.hidden = true
  copy.disabled = true
  copy.textContent = '复制 Markdown'
  byId('empty').hidden = !!message
  feedback.textContent = message
  feedback.className = ''
}
async function request(kind,options = {}) {
  const response = await fetch('/api/pay',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({kind,sample:sample.value,...options})
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error)
  return result
}
function reason(error) {
  return error instanceof TypeError ? '无法连接本机服务，请检查终端。' : error.message
}
async function show(button,id) {
  if (busy) return
  pending(true)
  for (const row of list.children) row.setAttribute('aria-pressed',String(row === button))
  evidence.textContent = '读取中…'
  try {
    const {data} = await request('detail',{id})
    const title = document.createElement('strong')
    title.textContent = data.id + ' · 来源 ' + data.source + ' v' + data.version
    evidence.replaceChildren(title,data.note)
  } catch (error) { evidence.textContent = reason(error) }
  finally { pending(false) }
}
async function refresh() {
  reset()
  list.replaceChildren()
  byId('total').textContent = ''
  evidence.textContent = '读取中…'
  pending(true)
  try {
    const {data} = await request('list')
    byId('total').textContent = String(data.length)
    for (const row of data) {
      const button = document.createElement('button')
      const title = document.createElement('span')
      const status = document.createElement('span')
      title.textContent = row.id
      status.textContent = row.status
      status.className = row.status === '阻塞' ? 'warn' : 'done'
      button.setAttribute('aria-pressed','false')
      button.append(title,status)
      button.onclick = () => show(button,row.id)
      list.append(button)
    }
    evidence.textContent = '选择一张工单，查看原始记录。'
  } catch (error) { evidence.textContent = reason(error) }
  finally { pending(false) }
}
sample.onchange = refresh
document.querySelector('form').onsubmit = async event => {
  event.preventDefault()
  if (busy) return
  reset('正在查询工单并核对统计…')
  pending(true)
  try {
    const result = await request('draft',{disconnect:disconnect.checked})
    draft.textContent = result.markdown
    draft.hidden = false
    feedback.textContent = '统计已核对 · 请复查来源'
  } catch (error) {
    reset(reason(error))
    feedback.className = 'error'
  } finally { pending(false) }
}
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(draft.textContent)
    copy.textContent = '已复制'
  } catch { feedback.textContent = '复制不可用，请手动选中草稿。' }
}
refresh()
