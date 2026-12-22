import { DatabaseSync } from 'node:sqlite'
import { terms } from '../../src/bm25.ts'
import { retrieve, question } from '../../src/retrieval.ts'
import { sample } from './sample.ts'

const db = await sample()
try {
  const {docs} = retrieve(db)
  for (const mode of ['raw','words']) {
    const fts = new DatabaseSync(':memory:')
    try {
      const option = mode==='raw' ? '' : `,tokenize="unicode61 tokenchars '-'" `
      fts.exec('CREATE VIRTUAL TABLE ft USING fts5(key UNINDEXED,body'+option+')')
      const add = fts.prepare('INSERT INTO ft VALUES(?,?)')
      for (const d of docs) add.run(d.key,mode==='raw'?d.text:terms(d.text).join(' '))
      fts.exec("CREATE VIRTUAL TABLE vocab USING fts5vocab(ft,'row')")
      console.log(mode,'词表',fts.prepare(`SELECT term FROM vocab WHERE term LIKE 'pay%'
        OR term LIKE '%测试组%' OR term LIKE '%回调%' OR term='103'`).all().map(r => r.term))
      const search = fts.prepare(`SELECT key,bm25(ft) AS rank FROM ft WHERE ft MATCH ?
        ORDER BY rank,key LIMIT 3`)
      for (const query of ['PAY-103','回调',question]) {
        const expression = terms(query).map(t => '"'+t+'"').join(' OR ')
        console.log(mode,query,expression)
        console.table(search.all(expression))
      }
    } finally { fts.close() }
  }
} finally { db.close() }
