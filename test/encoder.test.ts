import test from 'node:test'
import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import card from '../encoder/model.json' with {type:'json'}

test('031 运行时缺资源或摘要不符时先失败，不下载也不改写文件',() => {
  mkdirSync('.local',{recursive:true})
  const path = mkdtempSync('.local/encoder-test-')
  function run() {
    return spawnSync(process.execPath,['--input-type=module','-e',`
      import {checkFiles} from './encoder/resources.mjs'
      globalThis.fetch = () => { throw Error('错误地发起联网') }
      await checkFiles()
    `],{env:{...process.env,PAY_RESOURCES:path},encoding:'utf8'})
  }
  const missing = run()
  assert.notEqual(missing.status,0)
  assert.match(missing.stderr,/缺少 config.json/)
  mkdirSync(path+'/'+card.repo,{recursive:true})
  writeFileSync(path+'/'+card.repo+'/config.json','{}')
  const broken = run()
  assert.notEqual(broken.status,0)
  assert.match(broken.stderr,/模型文件摘要不符 config.json/)
  assert.equal(readFileSync(path+'/'+card.repo+'/config.json','utf8'),'{}')
})
