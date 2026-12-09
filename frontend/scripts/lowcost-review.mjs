import { chromium, expect } from '@playwright/test'

const pin = process.env.DEMO_TEST_SPKI
if (!pin || !/^[A-Za-z0-9+/]{43}=$/.test(pin)) throw new Error('Missing test certificate pin')
const browser = await chromium.launch({ args: ['--no-proxy-server', '--ignore-certificate-errors-spki-list=' + pin] })
try {
  const page = await browser.newPage()
  await page.goto('https://127.0.0.1:19443')
  for (const [locale, heading] of [['en','Community forum'],['zh-CN','社区论坛'],['ja','コミュニティフォーラム']]) {
    await page.locator('header select').selectOption(locale)
    await page.reload()
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    await expect(page.locator('.thread-list .topic')).toHaveCount(8)
  }
} finally {
  await browser.close()
}
