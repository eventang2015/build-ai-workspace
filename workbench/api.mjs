import 'reflect-metadata'
import { Body, Controller, Inject, Module, Post, BadRequestException, ForbiddenException,
  ServiceUnavailableException } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { InvalidRequest, ReportDenied } from '../src/application.ts'

const reports=Symbol('reports')

class ReportsController {
  constructor(generate) { this.generate=generate }

  async create(input) {
    try { return await this.generate(input) }
    catch(error) {
      if(error instanceof InvalidRequest) throw new BadRequestException(error.message)
      if(error instanceof ReportDenied) throw new ForbiddenException('未授权或范围已改变')
      console.error('生成失败',error.message)
      throw new ServiceUnavailableException('周报未生成，请检查本机工具、证据与模型')
    }
  }
}

// 在标准 JavaScript 中显式调用装饰器，继续由 Node 直接加载课程源码。
Inject(reports)(ReportsController,undefined,0)
Body()(ReportsController.prototype,'create',0)
Post()(ReportsController.prototype,'create',Object.getOwnPropertyDescriptor(ReportsController.prototype,'create'))
Controller('api/reports')(ReportsController)

export async function serve(generate) {
  class AppModule {}
  Module({controllers:[ReportsController],providers:[{provide:reports,useValue:generate}]})(AppModule)
  const app=await NestFactory.create(AppModule,{logger:false,abortOnError:false})
  let origin
  app.use((req,res,next)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    if(!origin || 'http://'+req.headers.host!==origin || req.headers.origin!==origin ||
       !req.is('application/json')) return res.status(403).json({message:'请从本机应用提交 JSON'})
    next()
  })
  try {
    await app.listen(0,'127.0.0.1')
    origin=await app.getUrl()
    return {origin,close:()=>app.close()}
  } catch(error) {await app.close();throw error}
}
