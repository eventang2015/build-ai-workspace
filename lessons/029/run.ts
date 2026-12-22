import { mkdirSync, readFileSync } from 'node:fs'
import { openLibrary, parseSource, saveSources, team } from '../../src/library.ts'
import { buildChunks, readableChunks } from '../../src/chunks.ts'

mkdirSync('.local',{recursive:true})
const db = openLibrary('.local/chunks.sqlite')
try {
  const key = process.argv[2]
  if (key) {
    const chunk = readableChunks(db,team,'heading',key)[0]
    if (!chunk) throw Error('找不到可读的标题片段')
    console.log(chunk.key,chunk.path,'\n'+chunk.text)
  } else {
    const data = readFileSync(new URL('brief.md',import.meta.url))
    const record = await parseSource({...team,id:'BRIEF',version:1,file:'brief.md'},data)
    saveSources(db,[record])
    for (const mode of ['fixed','overlap','heading'] as const) {
      buildChunks(db,team,mode)
      const parts = readableChunks(db,team,mode)
      const size = parts.reduce((n,p) => n+p.text.length,0)
      const length = record.pages.reduce((n,p) => n+p.length,0)
      const hit = parts.find(p => p.text.includes('PAY-103') && p.text.includes('测试组') && p.text.includes('12月22日前'))
      console.log(mode,'段数',parts.length,'总长度',size,'额外',size-length,'完整',hit?.key ?? '无')
      for (const part of parts) console.log(part.key,part.path,JSON.stringify(part.text))
    }
  }
} finally { db.close() }
