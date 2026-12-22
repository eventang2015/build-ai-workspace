import { createHash } from 'node:crypto'
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import card from './model.json' with {type:'json'}

export const root = resolve(process.env.PAY_RESOURCES || '.local/resources')
export const digest = bytes => createHash('sha256').update(bytes).digest('hex')

export async function checkFiles(prepare=false) {
  let bytes = 0
  for (const [file,expected] of Object.entries(card.files)) {
    const path = resolve(root,card.repo,file)
    if (!existsSync(path)) {
      if (!prepare) throw Error('缺少 '+file+'，请先运行 npm run encoder:prepare')
      const url = 'https://huggingface.co/'+card.repo+'/resolve/'+card.revision+'/'+file+'?download=true'
      const response = await fetch(url)
      if (!response.ok) throw Error('下载失败 '+file+' HTTP '+response.status)
      const data = new Uint8Array(await response.arrayBuffer())
      if (digest(data)!==expected) throw Error('下载内容校验失败 '+file)
      mkdirSync(dirname(path),{recursive:true})
      writeFileSync(path,data,{flag:'wx'})
    }
    const data = readFileSync(path)
    if (digest(data)!==expected) throw Error('模型文件摘要不符 '+file)
    bytes += data.length
  }
  return bytes
}

if (import.meta.main) console.log(card.repo,card.revision,await checkFiles(true),'bytes 已校验')
