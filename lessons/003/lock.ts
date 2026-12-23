import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fit, classify, history, split } from './risk.ts'

const original = fit(history.filter(h=>h.observed < split)).threshold
const four = history.filter(h=>h.observed >= split)
const later = [{id:'H-11',waiting:2},{id:'H-12',waiting:3}]
type Row = {id:string, waiting:number}

function predict(rows:Row[], threshold:number) {
  return {threshold, guesses:rows.map(({id,waiting})=>({id,waiting,alert:classify(waiting,threshold)}))}
}
const first = '.local/first-predictions.json'
const second = '.local/second-predictions.json'
const load = (p:string)=>JSON.parse(readFileSync(p,'utf8'))
function save(p:string, record:unknown) {
  writeFileSync(p,JSON.stringify(record,null,2)+'\n',{flag:'wx'})
  console.log('封存',p,record)
}
function score(saved:ReturnType<typeof predict>, rows:Row[], truth:Map<string,boolean>) {
  assert.deepEqual(saved,predict(rows,saved.threshold),'预测记录有变化')
  const result = saved.guesses.map(g=>{
    assert.ok(truth.has(g.id))
    const actual = truth.get(g.id)
    return {...g,actual,result:g.alert===actual?'正确':g.alert?'误报':'漏报'}
  })
  console.table(result)
  console.log('阈值',saved.threshold,'总数',result.length,
    '误报',result.filter(r=>r.result==='误报').length,'漏报',result.filter(r=>r.result==='漏报').length)
}

const [op,parameter] = process.argv.slice(2)
mkdirSync('.local',{recursive:true})
if (op==='first') save(first,predict(four,original))
else {
  const locked = load(first)
  assert.deepEqual(locked,predict(four,original),'首轮预测被改动')
  if (op==='score') score(locked,four,new Map(four.map(h=>[h.id,h.late])))
  else if (op==='second') {
    assert.match(parameter??'',/^[0-6]$/,'使用 0 到 6 的整数阈值')
    save(second,[predict(later,original),predict(later,Number(parameter))])
  } else if (op==='reveal') {
    const records = load(second)
    assert.equal(records.length,2)
    assert.equal(records[0].threshold,original)
    assert.ok(Number.isInteger(records[1].threshold) && records[1].threshold>=0 && records[1].threshold<=6)
    const truth = new Map<string,boolean>(JSON.parse(readFileSync(new URL('./later.json',import.meta.url),'utf8')))
    for(const record of records) score(record,later,truth)
  } else throw Error('可用 first、score、second 或 reveal')
}
