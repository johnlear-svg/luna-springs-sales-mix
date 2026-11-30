import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const OUT_DIR = '/cursor/stores/self/docs'
mkdirSync(OUT_DIR, { recursive: true })
const OUT = join(OUT_DIR, 'luna-springs-weekly-report.pdf')

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' })
await page.evaluate(() => {
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith('nightcap-sales-mix-')) localStorage.removeItem(k)
  }
})
await page.reload({ waitUntil: 'networkidle' })
await page.waitForSelector('#report #snapshot')

// Use last week so trackers show populated trailing weeks
const select = page.locator('.week-select-wrap select, select').first()
const options = await select.locator('option').allTextContents()
if (options.length > 1) {
  await select.selectOption({ index: options.length - 1 })
  await page.waitForTimeout(500)
}

const weekLabel = await page.locator('.week-print-title').innerText().catch(() => 'weekly')
await page.emulateMedia({ media: 'print' })
await page.pdf({
  path: OUT,
  // Landscape A4
  landscape: true,
  format: 'A4',
  printBackground: true,
  margin: { top: '8mm', right: '8mm', bottom: '8mm', left: '8mm' },
  preferCSSPageSize: true,
})

console.log(JSON.stringify({ saved: OUT, week: weekLabel.trim(), landscape: true, coloured: true }, null, 2))
await browser.close()
