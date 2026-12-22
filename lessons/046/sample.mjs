import { initPreferences, saveOrder } from '../../src/preferences.ts'
import { scene } from '../045/sample.ts'
import { author } from '../044/sample.ts'

export const fixed={
  mode:'fixed',
  async invoke(_messages,{schema}) {
    const content=schema?.properties?.done?'{"done":2,"blocked":["PAY-103"]}':
      schema?.properties?.owner?'{"blocked":"PAY-103","owner":"测试组","due":"12月22日前","source":"M1"}':
      '本周首次完成12项。'
    return {content,usage:null,finish:'fixed'}
  }
}

export function setup() {
  const db=initPreferences(scene())
  saveOrder(db,author,'risk','确认')
  return db
}
