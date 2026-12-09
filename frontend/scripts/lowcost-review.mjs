import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ ignoreHTTPSErrors: true })
  await page.goto('https://localhost:19443')
  for (const [locale, heading] of [['en','Community forum'],['zh-CN','社区论坛'],['ja','コミュニティフォーラム']]) {
    await page.locator('header select').selectOption(locale)
    await page.reload()
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    await expect(page.locator('.thread-list .topic')).toHaveCount(8)
  }
} finally {
  await browser.close()
}
