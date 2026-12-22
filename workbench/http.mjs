import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'

export async function listen(controllers,providers,assets) {
  class AppModule {}
  Module({controllers,providers})(AppModule)
  const app=await NestFactory.create(AppModule,{logger:false,abortOnError:false})
  let origin
  app.use((req,res,next)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const read=req.method==='GET'
    if(!origin || 'http://'+req.headers.host!==origin ||
       (req.headers.origin!==origin && !(read && !req.headers.origin)) ||
       (!read && !req.is('application/json'))) return res.status(403).json({message:'请从本机应用操作'})
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    const asset=read && assets?.get(req.path)
    if(asset) return res.type(asset.mime).send(asset.bytes)
    next()
  })
  try {
    await app.listen(0,'127.0.0.1')
    origin=await app.getUrl()
    return {origin,close:()=>app.close()}
  } catch(error) {await app.close();throw error}
}
