import { expect, test } from '@playwright/test'

test('shows the live proxied API, reports a failed check and recovers', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'View service status' }).click()
  const status = page.getByRole('status')
  await expect(status).toHaveText('Operational')
  await page.route('**/api/health', route => route.fulfill({ status: 502, body: '' }))
  await page.getByRole('button', { name: 'Check again' }).click()
  await expect(status).toContainText('HTTP 502')
  await page.unroute('**/api/health')
  await page.getByRole('button', { name: 'Check again' }).click()
  await expect(status).toHaveText('Operational')
})
