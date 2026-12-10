import { readFileSync } from 'node:fs'
import { setTimeout as pause } from 'node:timers/promises'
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
  await page.locator('header select').selectOption('en')
  await page.locator('header a[href="/register"]').click()
  const handle = page.getByLabel('Handle', {exact:true})
  const password = readFileSync(process.env.CONTROLLED_BROWSER_PASSWORD_FILE,'utf8').trim()
  const submit = page.getByRole('button', {name:'Register',exact:true})
  await handle.fill('guest_first')
  await page.locator('input[name="password"]').fill(password)
  await submit.click()
  await expect(page.getByRole('alert')).toHaveText('Handle unavailable')
  await handle.fill('browser_member')
  await submit.click()
  await expect(page).toHaveURL(/\/login\?registered=1$/)
  await handle.fill('browser_member')
  await page.locator('input[name="password"]').fill(password)
  await page.getByRole('button',{name:'Sign in'}).click()
  await page.getByRole('button',{name:'New community'}).click()
  await page.getByLabel('Community name').fill('Browser workshop')
  await page.getByRole('button',{name:'Create community'}).click()
  await page.getByLabel('Board name').fill('Workshop board')
  await pause(1200)
  await page.getByRole('button',{name:'Create board'}).click()
  await page.getByRole('link',{name:'Workshop board',exact:true}).click()
  await page.getByLabel('Post title').fill('Browser discussion')
  await page.getByLabel('Post body').fill('A persistent browser post.')
  await pause(1200)
  await page.getByRole('button',{name:'Publish post'}).click()
  await expect(page.getByRole('heading',{name:'Browser discussion'})).toBeVisible()
  await page.getByLabel('Comment',{exact:true}).fill('A persistent browser reply.')
  await pause(1200)
  await page.getByRole('button',{name:'Publish comment'}).click()
  await expect(page.getByText('A persistent browser reply.',{exact:true})).toBeVisible()
} finally { await browser.close() }
