import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const file=process.argv[2] ?? new URL('./observed.json',import.meta.url)
const {rows}=JSON.parse(readFileSync(file,'utf8'))
for(const {text,stop,usage} of rows) {
  const chars=[...text], split=1
  const parts=[chars.slice(0,split).join(''),chars.slice(split).join('')].filter(Boolean)
  const render=(pieces,last)=>({
    pieces:pieces.length,text:pieces.join(''),finish:last?.stop ?? '未知',
    reported:last?.usage?.completion_tokens ?? '未知'
  })
  const one=render([text],{stop,usage})
  const two=render(parts,{stop,usage})
  const lost=render(parts)
  const limit=render(parts,{stop:'length'})
  assert.equal(one.text,two.text)
  assert.equal(one.finish,two.finish)
  assert.equal(one.reported,two.reported)
  assert.equal(lost.text,text)
  assert.equal(lost.finish,'未知')
  assert.equal(lost.reported,'未知')
  assert.equal(limit.finish,'length')
  console.table([one,two,lost,limit])
}
