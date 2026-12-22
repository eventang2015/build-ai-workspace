import { mkdirSync } from 'node:fs'
import { openLibrary, importSamples, readablePages, team } from '../../src/library.ts'
import sources from './sources.json' with {type:'json'}

mkdirSync('.local',{recursive:true})
const db = openLibrary('.local/library.sqlite')
try {
  const arg = process.argv[2] ?? 'import'
  if (arg === 'import') {
    await importSamples(db,sources)
    console.table(db.prepare(`SELECT id,version,page,status,length(body) AS characters
      FROM pages ORDER BY id,page`).all())
  } else if (arg === 'read') {
    const pages = readablePages(db,team)
    console.log('PAY / team',pages.map(p => p.id + '@' + p.version + '/' + p.page))
    const page = pages.find(p => p.id === 'MIN' && p.page === 2)
    if (!page) throw Error('未找到已授权的纪要第 2 页，请先运行 npm run library')
    console.log(page.hash,page.body)
    const audit = readablePages(db,{project:'OPS',audience:'audit'})
    console.log('OPS / audit',audit.map(p => p.id))
  } else throw Error('请选择 import 或 read')
} finally { db.close() }
