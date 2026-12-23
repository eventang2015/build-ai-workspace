import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build, selectModel } from '../../scripts/local.ts'
import { endpoint } from '../../src/model.ts'

async function read(path:string) {
  const response = await fetch(new URL(path,endpoint),{redirect:'error',signal:AbortSignal.timeout(5000)})
  console.log(path,'HTTP',response.status)
  assert.equal(response.status,200,'先检查本次启动日志，等服务就绪')
  return response.json()
}
const health = await read('/health')
assert.equal(health.status,'ok')
const props = await read('/props')
const window = props.default_generation_settings?.n_ctx
assert.ok(Number.isSafeInteger(window) && window > 0,'缺少实际窗口')
console.log('状态',health.status,'实际窗口',window)
if (process.argv.includes('--budget')) {
  const record = JSON.parse(readFileSync('.local/verify-default.json','utf8'))
  const card = selectModel()
  assert.equal(record.build,build,'运行器不同')
  assert.equal(record.card.file,card.file)
  assert.equal(record.card.sha256,card.sha256,'模型文件不同')
  assert.ok(Number.isSafeInteger(record.peak) && record.peak > 0)
  console.log(card.file,card.sha256,'上一轮峰值字节',record.peak)
  for (const needed of [1500,3000]) {
    console.log('最低位置',needed,'窗口足够',window>=needed,'峰值在预算内',record.peak<=2_000_000_000)
  }
}
