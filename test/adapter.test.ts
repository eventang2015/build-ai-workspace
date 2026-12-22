import test from 'node:test'
import { checkFramework } from '../lessons/024/check.ts'

test('024 不加载框架即可复核两条真实调用记录',() => {
  checkFramework('lessons/024/observed.json')
})
