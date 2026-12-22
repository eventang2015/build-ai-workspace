export function openEncoder():Promise<{
  bytes:number
  encode(text:string):Promise<{model:string,values:Float32Array}>
  close():Promise<void>
}>
