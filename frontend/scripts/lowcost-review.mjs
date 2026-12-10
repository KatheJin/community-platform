import { chromium, expect } from '@playwright/test'

const pin = process.env.DEMO_TEST_SPKI
if (!pin || !/^[A-Za-z0-9+/]{43}=$/.test(pin)) throw new Error('Missing test certificate pin')
const browser = await chromium.launch({ args: ['--no-proxy-server', '--ignore-certificate-errors-spki-list=' + pin] })
try {
  const page = await browser.newPage()
  await page.goto('https://127.0.0.1:19443')
  for (const [locale, heading, sourceLink] of [
    ['en','Community forum','View the source on GitHub'],
    ['zh-CN','社区论坛','在 GitHub 查看源代码'],
    ['ja','コミュニティフォーラム','GitHub でソースコードを見る'],
  ]) {
    await page.locator('header select').selectOption(locale)
    await page.reload()
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    await expect(page.locator('.demo-label')).toContainText('RBAC')
    const source = page.getByRole('link', { name: sourceLink, exact: true })
    await expect(source).toBeVisible()
    await expect(source).toHaveAttribute('href', 'https://github.com/KatheJin/community-platform')
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('header a[href="/register"]')).toHaveCount(0)
    const topic = page.locator('.thread-list .topic')
    await expect(topic).toHaveCount(8)
    await topic.first().click()
    await expect(page).toHaveURL(/\/posts\/\d+$/)
    await expect(page.locator('.demo-label')).toBeVisible()
    await expect(page.locator('.demo-label a')).toHaveCount(0)
    await page.locator('a.brand').click()
    await expect(source).toBeVisible()
  }
} finally {
  await browser.close()
}
