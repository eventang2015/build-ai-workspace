import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const input = JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const {race,afterFailure,retry,final} = input.proof ?? input
assert.equal(race.length,2)
const overlap = Math.min(...race.map(r=>r.end))-Math.max(...race.map(r=>r.start))
const winners = race.filter(r=>r.won)
assert.ok(overlap>0)
assert.notEqual(race[0].pid,race[1].pid)
assert.equal(winners.length,1)
assert.deepEqual(winners[0].inside,[1,0])
assert.deepEqual(afterFailure,[1,0,0])
assert.ok(retry.won && retry.receipt)
assert.deepEqual(final,[1,1,1])
console.log('交集毫秒',overlap,'胜者',winners[0].worker,'事务内',winners[0].inside,'回滚后',afterFailure,'重试后',final)
