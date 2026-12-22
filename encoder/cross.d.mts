export function openReranker():Promise<{
  bytes:number
  score(query:string,text:string):Promise<number>
  close():Promise<void>
}>
