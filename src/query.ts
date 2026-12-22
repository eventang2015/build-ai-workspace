import { dispatch, demoSession, localReader } from './tools.ts'

const [name,project,id,...extra] = process.argv.slice(2)
if (extra.length) throw Error('只接受工具名、项目和可选工单号')
const args = id === undefined ? {project} : {project,id}
const result = await dispatch(demoSession,{name,args},localReader())
console.log(JSON.stringify(result,null,2))
if (result.status === 'denied' || result.status === 'fault') process.exitCode = 1
