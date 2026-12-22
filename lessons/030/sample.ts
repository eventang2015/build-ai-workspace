import { importSamples, openLibrary, team } from '../../src/library.ts'
import { buildChunks } from '../../src/chunks.ts'
import sources from '../028/sources.json' with {type:'json'}

export async function sample() {
  const db = openLibrary(':memory:')
  try {
    await importSamples(db,sources)
    buildChunks(db,team,'line')
    return db
  } catch (err) {
    db.close()
    throw err
  }
}

// 仅供这个内存实验使用。按依赖顺序删除本次载入的纪要。
export function removeMinutes(db:ReturnType<typeof openLibrary>) {
  db.exec(`BEGIN;
    DELETE FROM chunks WHERE id='MIN';
    DELETE FROM pages WHERE id='MIN';
    DELETE FROM versions WHERE id='MIN';
    DELETE FROM sources WHERE id='MIN';
    COMMIT;`)
  buildChunks(db,team,'line')
}
