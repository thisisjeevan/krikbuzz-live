import { test, expect } from '@playwright/test'
for (const width of [1440, 820, 390]) {
  test('match flows ' + width, async ({ page, context }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 })
    const suffix = String(Date.now()).slice(-9)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 200))
    })
    await page.goto('/')
    const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click()
    await expect(page.locator('.badge.on')).toBeVisible()
    await expect(page.locator('canvas')).toBeVisible({ timeout: 15000 })
    const mark = await page.evaluate(() => JSON.parse(localStorage.match).at(-1).seq)
    await page.waitForFunction((n) => JSON.parse(localStorage.match).at(-1).seq > n, mark)
    await expect
      .poll(() =>
        page
          .locator('canvas')
          .first()
          .evaluate((el) => {
            const gl = (el as HTMLCanvasElement).getContext('webgl2')
            return (
              !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 100 && gl.drawingBufferHeight > 100
            )
          }),
      )
      .toBeTruthy()
    await page.waitForTimeout(900)
    await page.screenshot({ path: 'test-results/match' + width + '.png' })
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width)
    await click('Broadcast')
    await click('Tactical')
    await click('Replay')
    await click('Go live')
    await click('Tactical')
    await click('Lightweight')
    await expect(page.locator('.field')).toBeVisible()
    await click('Scorecard')
    await expect(page.locator('.feed table').first()).toBeVisible()
    await click('Top scorer?')
    await expect(page.locator('.response')).toContainText('leads')
    await click('Vision')
    await expect(page.locator('.wheel')).toBeVisible()
    if (process.env.EDGE_URL) {
      expect(await page.evaluate(() => sessionStorage.token)).toBeFalsy()
      expect(errors).toEqual([])
      return
    }
    await click('Predictions')
    await click('6-10')
    await click('New fan? Create account')
    await page.getByPlaceholder('Display name').fill('Fan' + width + suffix)
    await page.getByPlaceholder('Email').fill('fan' + width + suffix + '@example.com')
    await page.locator('input[type=password]').fill('test-login-only')
    await click('Sign up')
    await click('Fan Zone')
    await page.getByLabel('Message', { exact: true }).fill('Great shot!')
    await click('Send')
    await expect(page.locator('.messages')).toContainText('Great shot!')
    await click('Predictions')
    if (await page.locator('.choices').count()) {
      await click('6-10')
      await expect(page.getByText('Prediction saved', { exact: false })).toBeVisible()
    }
    await click('Live Match')
    expect(errors).toEqual([])
  })
}
