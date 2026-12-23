import { pathToFileURL } from 'node:url'
import { count, readTickets, review, prompt } from '../../src/report.ts'

const mode=process.argv[2]
if (!['--mine','--reference'].includes(mode)) throw Error('请指定 --mine 或 --reference')
const {qwen}=mode==='--mine'
  ? await import(pathToFileURL('.local/request.mjs').href)
  : await import('../../src/model.ts')
const rows=readTickets('lessons/000/pay.json')
const raw=await qwen(prompt(rows),60000,fetch)
console.log('本机原答',JSON.stringify(raw))
console.log('核对结果',review(count(rows),raw))
