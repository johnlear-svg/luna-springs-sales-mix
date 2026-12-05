'use strict'

const { sql, readJson } = require('./db.cjs')

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(payload)
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message })
}

function summarizeWeek(row) {
  const payload = row.payload || {}
  const dataset = payload.dataset || {}
  const totals = dataset.totals || {}
  return {
    id: row.id,
    name: row.name,
    date: row.week_date,
    savedAt: row.saved_at,
    productCount: totals.productCount ?? null,
    netValueOfSales: totals.netValueOfSales ?? null,
    sourceFiles: payload.sourceFiles || null,
  }
}

/**
 * Handle /sales/api/* routes. Returns true if handled.
 * Caller must already have verified session.
 */
async function handleApi(req, res, { pathname, method }) {
  const path = pathname.replace(/\/+$/, '') || pathname

  if (path === '/sales/api/health' && method === 'GET') {
    sendJson(res, 200, { ok: true })
    return true
  }

  // —— Weeks ——
  if (path === '/sales/api/weeks' && method === 'GET') {
    const rows = await sql(
      `select id, name, week_date, saved_at, payload
       from sales_weeks
       order by week_date asc, name asc`,
    )
    sendJson(res, 200, {
      weeks: rows.map(summarizeWeek),
      items: rows.map((r) => r.payload),
    })
    return true
  }

  if (path === '/sales/api/weeks' && method === 'PUT') {
    const body = await readJson(req)
    if (!body || typeof body !== 'object' || !body.id) {
      sendError(res, 400, 'Week payload with id is required')
      return true
    }
    const id = String(body.id)
    const name = String(body.name || 'Week')
    const weekDate = String(body.date || body.week_date || '')
    if (!weekDate) {
      sendError(res, 400, 'Week date is required')
      return true
    }
    const savedAt = body.savedAt || new Date().toISOString()
    const payload = { ...body, id, name, date: weekDate, savedAt }
    await sql(
      `insert into sales_weeks (id, name, week_date, saved_at, payload)
       values ($1, $2, $3, $4::timestamptz, $5::jsonb)
       on conflict (id) do update set
         name = excluded.name,
         week_date = excluded.week_date,
         saved_at = excluded.saved_at,
         payload = excluded.payload`,
      [id, name, weekDate, savedAt, JSON.stringify(payload)],
    )
    sendJson(res, 200, { ok: true, week: summarizeWeek({ id, name, week_date: weekDate, saved_at: savedAt, payload }) })
    return true
  }

  const weekMatch = path.match(/^\/sales\/api\/weeks\/([^/]+)$/)
  if (weekMatch) {
    const id = decodeURIComponent(weekMatch[1])
    if (method === 'GET') {
      const rows = await sql(`select id, name, week_date, saved_at, payload from sales_weeks where id = $1`, [id])
      if (!rows.length) {
        sendError(res, 404, 'Week not found')
        return true
      }
      sendJson(res, 200, { week: rows[0].payload })
      return true
    }
    if (method === 'DELETE') {
      await sql(`delete from sales_weeks where id = $1`, [id])
      sendJson(res, 200, { ok: true })
      return true
    }
  }

  // —— Year comparison ——
  if (path === '/sales/api/year' && method === 'GET') {
    const rows = await sql(`select id, period, years, updated_at from sales_year_store where id = 'default'`)
    if (!rows.length) {
      sendJson(res, 200, { period: 'Feb–Nov', years: {} })
      return true
    }
    sendJson(res, 200, {
      period: rows[0].period,
      years: rows[0].years || {},
      updatedAt: rows[0].updated_at,
    })
    return true
  }

  if (path === '/sales/api/year' && method === 'PUT') {
    const body = await readJson(req)
    if (!body || typeof body !== 'object') {
      sendError(res, 400, 'Year store body is required')
      return true
    }
    const period = String(body.period || 'Feb–Nov')
    const years = body.years && typeof body.years === 'object' ? body.years : {}
    await sql(
      `insert into sales_year_store (id, period, years, updated_at)
       values ('default', $1, $2::jsonb, now())
       on conflict (id) do update set
         period = excluded.period,
         years = excluded.years,
         updated_at = now()`,
      [period, JSON.stringify(years)],
    )
    sendJson(res, 200, { ok: true, period, years })
    return true
  }

  if (path === '/sales/api/year' && method === 'DELETE') {
    await sql(
      `update sales_year_store set years = '{}'::jsonb, period = 'Feb–Nov', updated_at = now() where id = 'default'`,
    )
    sendJson(res, 200, { ok: true })
    return true
  }

  const yearMatch = path.match(/^\/sales\/api\/year\/(\d{4})$/)
  if (yearMatch && method === 'DELETE') {
    const year = yearMatch[1]
    const rows = await sql(`select years from sales_year_store where id = 'default'`)
    const years = { ...(rows[0]?.years || {}) }
    delete years[year]
    await sql(
      `update sales_year_store set years = $1::jsonb, updated_at = now() where id = 'default'`,
      [JSON.stringify(years)],
    )
    sendJson(res, 200, { ok: true, years })
    return true
  }

  sendError(res, 404, 'Unknown API route')
  return true
}

module.exports = { handleApi, sendJson, sendError }
