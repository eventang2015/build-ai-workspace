import 'reflect-metadata'
import { Body, Controller, Inject, Post, BadRequestException, ForbiddenException,
  ServiceUnavailableException } from '@nestjs/common'
import { listen } from './http.mjs'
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

export function serve(generate) {
  return listen([ReportsController],[{provide:reports,useValue:generate}])
}
