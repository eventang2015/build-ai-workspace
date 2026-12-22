import type { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { importSamples, saveSources, parseSource, team } from '../../src/library.ts'
import { buildChunks } from '../../src/chunks.ts'
import sources from '../028/sources.json' with {type:'json'}

export const audit = {project:'OPS',audience:'audit'}
export async function prepareCorpus(db:DatabaseSync) {
  await importSamples(db,sources)
  const newSources = [
    {...team,id:'NEAR',version:1,file:'nearby.md'},
    {...audit,id:'OTHER',version:1,file:'other.md'}
  ]
  saveSources(db,await Promise.all(newSources.map(source =>
    parseSource(source,readFileSync(new URL(source.file,import.meta.url))))))
  buildChunks(db,team,'line')
  buildChunks(db,audit,'line')
}
