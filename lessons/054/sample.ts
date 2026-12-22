import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { current,author } from '../044/sample.ts'
import { permission,supplement } from '../../src/snapshot.ts'
import missing from './missing.json' with {type:'json'}

export function registerCorrection(db:DatabaseSync) {
  const rows=[...current.rows,...missing]
  const sha256=createHash('sha256').update(JSON.stringify(rows)).digest('hex')
  permission(db,author,'NOW',2,true)
  supplement(db,author,{...current,rows,expected:19,sha256})
}
