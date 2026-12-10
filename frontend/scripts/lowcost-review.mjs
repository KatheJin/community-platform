import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const pin = process.env.DEMO_TEST_SPKI
if (!pin || !/^[A-Za-z0-9+/]{43}=$/.test(pin)) throw new Error('Missing test certificate pin')
const browser = await chromium.launch({ args: ['--no-proxy-server', '--ignore-certificate-errors-spki-list=' + pin] })
try {
  const page = await browser.newPage()
  const failures = []
  let step = 'initial home'
  page.on('response', response => {
    const path = new URL(response.url()).pathname
    const status = response.status()
    if (!path.startsWith('/api/') || (status !== 429 && status < 500)) return
    // Keep identifiers, queries, bodies and cookies out of CI logs.
    const category = ['site', 'auth', 'discussions', 'communities'].includes(path.split('/')[2])
      ? path.split('/')[2] : 'other'
    const failure = `${step}: ${category} HTTP ${status}`
    failures.push(failure)
    console.error(failure)
  })
  // Each document navigation opens a fresh batch of API requests. Space the
  // simulated visitor's actions while the unmodified load probe runs alongside.
  async function navigate(label, action) {
    await delay(3000)
    step = label
    await action()
  }
  await page.goto('https://127.0.0.1:19443')
  for (const [locale, heading, sourceLink] of [
    ['en','Community forum','View the source on GitHub'],
    ['zh-CN','社区论坛','在 GitHub 查看源代码'],
    ['ja','コミュニティフォーラム','GitHub でソースコードを見る'],
  ]) {
    await page.locator('header select').selectOption(locale)
    await navigate(locale + ' refresh', () => page.reload())
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
    await expect(page.locator('.demo-label')).toContainText('RBAC')
    const source = page.getByRole('link', { name: sourceLink, exact: true })
    await expect(source).toBeVisible()
    await expect(source).toHaveAttribute('href', 'https://github.com/KatheJin/community-platform')
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.locator('header a[href="/register"]')).toHaveCount(0)
    const topic = page.locator('.thread-list .topic')
    await expect(topic).toHaveCount(8)
    await navigate(locale + ' open post', () => topic.first().click())
    await expect(page).toHaveURL(/\/posts\/\d+$/)
    await expect(page.locator('.demo-label')).toBeVisible()
    await expect(page.locator('.demo-label a')).toHaveCount(0)
    await navigate(locale + ' return home', () => page.locator('a.brand').click())
    await expect(source).toBeVisible()
  }
  expect(failures).toEqual([])
} finally {
  await browser.close()
}
