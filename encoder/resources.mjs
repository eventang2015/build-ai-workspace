import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, linkSync, mkdirSync, unlinkSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { resolve, dirname } from 'node:path'
import encoder from './model.json' with {type:'json'}
import reranker from './reranker.json' with {type:'json'}

export const root = resolve(process.env.PAY_RESOURCES || '.local/resources')

async function verify(path,file,expected) {
  const hash = createHash('sha256')
  let bytes = 0
  for await (const chunk of createReadStream(path)) {
    bytes += chunk.length
    hash.update(chunk)
  }
  if (hash.digest('hex')!==expected) throw Error('模型文件摘要不符 '+file)
  return bytes
}

export async function checkFiles(prepare=false,name='encoder') {
  if (!['encoder','reranker'].includes(name)) throw Error('未知模型')
  const card = name==='encoder'?encoder:reranker
  let bytes = 0
  for (const [file,expected] of Object.entries(card.files)) {
    const path = resolve(root,card.repo,file)
    if (existsSync(path)) {
      bytes += await verify(path,file,expected)
      continue
    }
    if (!prepare) throw Error('缺少 '+file+'，请先运行 npm run '+name+':prepare')
    const url = 'https://huggingface.co/'+card.repo+'/resolve/'+card.revision+'/'+file+'?download=true'
    const response = await fetch(url)
    if (!response.ok) throw Error('下载失败 '+file+' HTTP '+response.status)
    mkdirSync(dirname(path),{recursive:true})
    const temp = path+'.'+randomUUID()+'.part'
    try {
      await pipeline(response.body,createWriteStream(temp,{flags:'wx'}))
      bytes += await verify(temp,file,expected)
      linkSync(temp,path)
    } finally { if (existsSync(temp)) unlinkSync(temp) }
  }
  return bytes
}

if (import.meta.main) {
  const name = process.argv[2] ?? 'encoder'
  const card = name==='encoder'?encoder:reranker
  console.log(card.repo,card.revision,await checkFiles(true,name),'bytes 已校验')
}
