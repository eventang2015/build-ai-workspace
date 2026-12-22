import assert from 'node:assert/strict'

// 用两次独立登录走完转交及复核，保留原来作者页的未刷新分享预览。
export async function confirmReview(browser,page,version) {
  const origin=new URL(page.url()).origin
  const href=await page.getByRole('link',{name:'评论与转交 v'+version,exact:true}).getAttribute('href')
  assert.ok(href.startsWith('#thread/'))
  const author=await browser.newPage()
  const other=await browser.newPage()
  try {
    for(const p of [author,other]) {
      p.setDefaultTimeout(60000)
      await p.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort())
    }
    await author.goto(origin+'/'+href)
    await author.getByRole('button',{name:/作者/}).click()
    await author.getByLabel('评论区块').selectOption('risk')
    await author.getByLabel('评论内容').fill('请核对风险与六人名单')
    await author.getByRole('button',{name:'添加评论'}).click()
    const target=author.locator('.comment').last()
    await target.getByRole('button').click()
    await author.getByText('已交给陈复核').waitFor()
    const link=await target.locator('a').getAttribute('href')
    await other.goto(origin+'/')
    await other.getByRole('button',{name:/同组成员/}).click()
    await other.getByRole('link',{name:'待办'}).click()
    await other.locator('a[href="'+link+'"]').click()
    await other.getByText('请核对风险与六人名单').waitFor()
    assert.equal(await other.locator('.edition').innerText(),await author.locator('.edition').innerText())
    await other.getByText(/陈、周、吴、许、何、赵/).waitFor()
    await other.getByRole('button',{name:'确认本版及六人名单'}).click()
    await other.getByText('已复核 v'+version+'，等待作者确认交付').waitFor()
    await page.getByRole('button',{name:'核对接收人'}).click()
  } finally {
    await other.close()
    await author.close()
  }
}
