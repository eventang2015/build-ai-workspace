import { AsyncLocalStorage } from 'node:async_hooks'

export type Stage='list'|'detail'|'retrieve'|'model'|'verify'|'handoffSearch'|'handoffModel'|'handoffCheck'
export type Step=<T>(name:Stage,action:()=>Promise<T>,metric?:(result:T)=>number)=>Promise<T>
export type Dispatch=<T>(task:string,execute:()=>Promise<T>)=>Promise<T>

const current=new AsyncLocalStorage<Step>()
export function observing<T>(record:Step,work:()=>Promise<T>) {
  return current.run(record,work)
}

export const step:Step=(name,action,metric)=>{
  const record=current.getStore()
  return record?record(name,action,metric):action()
}
