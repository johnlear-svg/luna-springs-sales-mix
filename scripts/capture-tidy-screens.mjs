import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const OUT = '/cursor/stores/self/media'
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } })
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' })
await page.evaluate(() => {
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith('nightcap-sales-mix-')) localStorage.removeItem(k)
  }
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForSelector('.brunch-trends')

const select = page.locator('.week-select-wrap select, select').first()
const options = await select.locator('option').allTextContents()
if (options.length > 1) {
  await select.selectOption({ index: options.length - 1 })
  await page.waitForTimeout(400)
}

for (const { sel, file } of [
  { sel: '.brunch-trends', file: 'brunch-10week-tracker.png' },
  { sel: '.cocktail-top10-trends', file: 'cocktail-top10-trend.png' },
]) {
  const el = page.locator(sel).first()
  await el.scrollIntoViewIfNeeded()
  await page.waitForTimeout(250)
  const path = join(OUT, file)
  await el.screenshot({ path })
  console.log('saved', path)
}

await browser.close()
