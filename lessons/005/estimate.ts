import models from './models.json' with { type: 'json' }

export function idealBytes(parameters: number, bits: number) {
  if (![parameters, bits, parameters * bits].every(n => Number.isSafeInteger(n) && n > 0)) {
    throw Error('参数量和位宽应为正整数，乘积不能超出安全整数范围')
  }
  return Math.ceil(parameters * bits / 8)
}

export function diskCheck(bytes: number, available: number) {
  if (!Number.isSafeInteger(available) || available < 0) throw Error('磁盘预算应为非负整数字节数')
  return bytes > available ? '单文件超预算' : '单文件可放下，运行待测'
}

if (import.meta.main) {
  const start = performance.now()
  const budget = Number(process.argv[2] ?? 1_200_000_000)
  for (const card of models) {
    console.log(card.repo, card.role, card.license)
    console.log('来源', `https://huggingface.co/${card.repo}/tree/${card.revision}`)
    console.log('理想 4 位字节数', idealBytes(card.parameters, 4),
      '发布页字节数', card.bytes, diskCheck(card.bytes, budget))
  }
  console.log('生成程序、上下文缓存、工作区与整机峰值均待测，不自动换模型')
  console.log('耗时 ms', (performance.now() - start).toFixed(2))
}
