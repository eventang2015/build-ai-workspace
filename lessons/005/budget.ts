import assert from 'node:assert/strict'
import models from './models.json' with { type: 'json' }
import { diskCheck } from './estimate.ts'

export function budget(bytes:number) {
  return models.map(card=>({
    file:card.file, sha256:card.sha256, bytes:card.bytes, disk:diskCheck(card.bytes,bytes),
    measuredWindow:null, peakBytes:null
  }))
}
if(import.meta.main) {
  for(const model of models) {
    assert.equal(diskCheck(model.bytes,model.bytes),'单文件可放下，运行待测')
    assert.equal(diskCheck(model.bytes,model.bytes-1),'单文件超预算')
  }
  console.log(budget(Number(process.argv[2]??800000000)))
}
