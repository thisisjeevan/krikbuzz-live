import { test, expect } from '@playwright/test'
test('offline reload and sequence catch-up', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await expect(page.locator('.badge.on')).toBeVisible()
  const seq = await page.evaluate(() => JSON.parse(localStorage.match).at(-1).seq)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText('Offline', { exact: true })).toBeVisible()
  await expect(page.locator('.runs').first()).toBeVisible()
  await page.waitForTimeout(5500)
  await context.setOffline(false)
  await expect(page.locator('.badge.on')).toBeVisible({ timeout: 15000 })
  await page.waitForFunction((n) => JSON.parse(localStorage.match).at(-1).seq >= n + 2, seq)
})
test('wicket notification handler', async ({ page, context }) => {
  await context.grantPermissions(['notifications'])
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  const worker = context.serviceWorkers()[0]
  await worker.evaluate(async () => {
    const sw = globalThis as any
    const ev = new sw.PushEvent('push', {
      data: JSON.stringify({ seq: 42, body: 'Wicket in test fixture' }),
    })
    sw.dispatchEvent(ev)
  })
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.tag),
      ),
    )
    .toContain('ball-42')
})
