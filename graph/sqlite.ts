import '../framework/offline.ts'
import { MemorySaver } from '@langchain/langgraph'
import { serialize,deserialize } from 'node:v8'
import type { DatabaseSync } from 'node:sqlite'

type Put=Parameters<MemorySaver['put']>
type Writes=Parameters<MemorySaver['putWrites']>

// 演练限定每个实例只处理一个线程，保留锁定版本的检查点及未合并写入。
// 这里只打开本机程序刚建立的文件，不能导入来源不明的序列化内容。
export class SQLiteSaver extends MemorySaver {
  private db:DatabaseSync
  private thread:string
  private revision=0

  constructor(db:DatabaseSync,thread:string) {
    super()
    this.db=db
    this.thread=thread
    db.exec(`CREATE TABLE IF NOT EXISTS graph_threads(
      id TEXT PRIMARY KEY,revision INTEGER NOT NULL,payload BLOB NOT NULL
    ) STRICT`)
    const row=db.prepare('SELECT revision,payload FROM graph_threads WHERE id=?').get(thread)
    if(row) {
      const saved=deserialize(Buffer.from(row.payload as Uint8Array))
      if(saved.id!==thread || saved.format!=='pay-1') throw Error('检查点格式不匹配')
      this.storage=saved.storage
      this.writes=saved.writes
      this.revision=Number(row.revision)
    }
  }

  private save() {
    const bytes=serialize({format:'pay-1',id:this.thread,storage:this.storage,writes:this.writes})
    const row=this.revision===0?
      this.db.prepare('INSERT INTO graph_threads VALUES(?,1,?) ON CONFLICT(id) DO NOTHING')
        .run(this.thread,bytes):
      this.db.prepare('UPDATE graph_threads SET revision=revision+1,payload=? WHERE id=? AND revision=?')
        .run(bytes,this.thread,this.revision)
    if(row.changes!==1) throw Error('检查点已被另一个实例更新，请重新读取')
    this.revision++
  }

  async put(...args:Put) {
    if(args[0].configurable?.thread_id!==this.thread) throw Error('线程不匹配')
    const config=await super.put(...args)
    this.save()
    return config
  }
  async putWrites(...args:Writes) {
    if(args[0].configurable?.thread_id!==this.thread) throw Error('线程不匹配')
    await super.putWrites(...args)
    this.save()
  }
  async deleteThread(id:string) {
    if(id!==this.thread) throw Error('线程不匹配')
    await super.deleteThread(id)
    this.save()
  }
}
