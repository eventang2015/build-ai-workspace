import assert from 'node:assert/strict'

export async function participant(browser,site,handle,delivery,errors) {
  const {codes,origin}=site
  const page=await browser.newPage({viewport:{width:1100,height:900}})
  page.setDefaultTimeout(60000)
  page.on('pageerror',e=>errors.push(e.name))
  await page.route('**/*',r=>{
    if(r.request().url().startsWith(origin+'/')) return r.continue()
    errors.push('unexpected origin')
    return r.abort()
  })
  await page.goto(origin+'/#receive/'+delivery)
  await page.getByLabel('本地账号').fill(handle)
  await page.getByLabel('临时口令').fill(codes.get(handle))
  const logged=page.waitForResponse(r=>r.url().endsWith('/login'))
  await page.getByRole('button',{name:'登录工作台'}).click()
  const {token,user}=await (await logged).json()
  const panel=page.locator('.reading')
  await panel.waitFor()
  async function submit() {
    const sent=page.waitForResponse(r=>r.url().endsWith('/readings')&&r.request().method()==='POST')
    await panel.getByRole('button',{name:'生成个人阅读版'}).click()
    const response=await sent
    assert.equal(response.status(),201)
    return (await response.json()).id
  }
  const wait=text=>panel.getByText(text,{exact:true}).waitFor()
  return {page,user,token,submit,panel,wait}
}
