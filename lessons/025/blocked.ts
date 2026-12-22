import { count } from '../../src/report.ts'
import { dispatch, type ReadTool, type Session } from '../../src/tools.ts'

// 选型实验的局部入口，未向主菜单或 MCP 发布新能力。
export async function blockedIds(session:Session, project:string, read:ReadTool) {
  const result = await dispatch(session,{name:'listTickets',args:{project}},read)
  if (result.status === 'empty') return []
  if (result.status !== 'ok' || !Array.isArray(result.data)) throw Error(result.status)
  return count(result.data).blocked
}
