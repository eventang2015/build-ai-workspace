import assert from 'node:assert/strict'
for(const prefix of ['🧭甲','A甲']) {
  const key='PAY-103', text=prefix+key+' 交样'
  const bytes=Buffer.byteLength(prefix), points=[...prefix].length, js=prefix.length
  for (const [unit,start] of Object.entries({bytes,points,js})) {
    console.log(prefix,unit,start,start+7,'直接切 JS 字符串',text.slice(start,start+7))
  }
  assert.equal(text.slice(js,js+7),key)
  assert.equal(Buffer.from(text).subarray(bytes,bytes+7).toString(),key)
  assert.equal([...text].slice(points,points+7).join(''),key)
  assert.notEqual(text.slice(bytes,bytes+7),key)
  if (prefix.startsWith('🧭')) assert.notEqual(text.slice(points,points+7),key)
}
