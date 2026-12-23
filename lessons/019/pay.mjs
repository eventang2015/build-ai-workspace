import { demoSession, dispatch, localReader } from '../../src/tools.ts'

const read = localReader()
const proposal = { name:'getTicket', args:{ project:'PAY', id:'PAY-103' } }
const result = await dispatch(demoSession, proposal, read)
if (result.status !== 'ok') throw Error(result.status)
const row = result.data
console.log(row.id, row.status, row.note, row.source, row.version)
