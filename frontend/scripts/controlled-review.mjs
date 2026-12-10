import { chromium, expect } from '@playwright/test'
const pin = process.env.DEMO_TEST_SPKI
if (!pin || !/^[A-Za-z0-9+/]{43}=$/.test(pin)) throw Error('Missing guest TLS pin')
const browser = await chromium.launch({args:['--no-proxy-server','--ignore-certificate-errors-spki-list='+pin]})
try {
  const page = await browser.newPage()
  await page.goto('https://127.0.0.1:19443')
  for (const [code,notice] of [
    ['en','You can own up to two communities.'],
    ['zh-CN','每人最多拥有两个社区。'],
    ['ja','所有できるコミュニティは2つまでです。'],
  ]) {
    await page.locator('header select').selectOption(code)
    await page.reload()
    await expect(page.locator('main')).toContainText(notice)
    await expect(page.locator('html')).toHaveAttribute('lang',code)
    await expect(page.locator('main a[href="https://github.com/KatheJin/community-platform"]')).toBeVisible()
    await page.locator('header a[href="/register"]').click()
    await expect(page.locator('input[name="password"]')).toBeVisible()
    await page.locator('header a.brand').click()
    await expect(page.locator('main')).toContainText(notice)
    await new Promise(resolve=>setTimeout(resolve,2000))
  }
} finally { await browser.close() }
