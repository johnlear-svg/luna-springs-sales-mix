import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const BASE = process.env.MODULE_URL || 'http://127.0.0.1:4177'
const UPLOADS = '/cursor/stores/bc-51b2bce8-6168-4267-89f6-2c01317077f3/uploads'
const OUT = process.env.SCREENSHOT_OUT || '/cursor/stores/bc-51b2bce8-6168-4267-89f6-2c01317077f3/media/sales-module-year-loaded.png'
const file2025 = path.join(UPLOADS, 'Product Sales 2025_Product Mix_Product Mix.csv')
const file2026 = path.join(UPLOADS, 'Product Sales 2026_Product Mix_Product Mix.csv')

mkdirSync(path.dirname(OUT), { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
page.setDefaultTimeout(120_000)

await page.goto(`${BASE}/sales/#year`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'Year comparison' }).click()
await page.getByRole('heading', { name: 'Load your Product Mix exports' }).waitFor()

const inputs = page.locator('input[type="file"][accept=".csv,text/csv"]')
await inputs.nth(0).setInputFiles(file2025)
await page.getByText(/Loaded .*2025/i).first().waitFor({ timeout: 120_000 })
await inputs.nth(1).setInputFiles(file2026)
await page.getByText(/Loaded .*2026/i).first().waitFor({ timeout: 120_000 })

await page.getByRole('heading', { name: /Year comparison|Doubles|Brunch/i }).first().waitFor({ timeout: 60_000 }).catch(() => {})
// Wait for report content (KPI / doubles calc)
await page.waitForSelector('.cmp-kpi, .doubles-calc, #brunch, .incentive-block', { timeout: 60_000 })

// Persistence across reload
await page.reload({ waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'Year comparison' }).click()
await page.getByText(/Loaded /i).first().waitFor({ timeout: 60_000 })
await page.waitForSelector('.cmp-kpi, .doubles-calc, .incentive-block', { timeout: 60_000 })

await page.screenshot({ path: OUT, fullPage: false })
console.log(JSON.stringify({ ok: true, screenshot: OUT }, null, 2))

await browser.close()
