'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { ensureMigrated } = require('./lib/db.cjs')
const { handleApi, sendJson } = require('./lib/api.cjs')

const DIST_DIR = path.join(__dirname, 'dist')
const BASE = '/sales'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}

/** CSP that allows only this module's own assets (no inline scripts). */
function salesCsp() {
  return [
    "default-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
  ].join('; ')
}

function securityHeaders(contentType) {
  return {
    'Content-Type': contentType,
    'Cache-Control': contentType.startsWith('text/html') ? 'no-store' : 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': salesCsp(),
  }
}

function refuseUnauthed(req, res, { pathname, method }) {
  const isApi = pathname === `${BASE}/api` || pathname.startsWith(`${BASE}/api/`)
  if (isApi) {
    sendJson(res, 401, { error: 'Authentication required' })
    return
  }
  // Page / asset: redirect to homepage login
  res.writeHead(303, {
    ...securityHeaders('text/html; charset=utf-8'),
    Location: '/login',
  })
  if (method !== 'HEAD') {
    res.end(
      '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Sign in</title></head><body><p><a href="/login">Sign in</a></p></body></html>',
    )
  } else {
    res.end()
  }
}

function safeJoin(root, rel) {
  const cleaned = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '')
  const full = path.join(root, cleaned)
  if (!full.startsWith(root)) return null
  return full
}

function sendFile(res, filePath, method) {
  const ext = path.extname(filePath).toLowerCase()
  const type = MIME[ext] || 'application/octet-stream'
  const data = fs.readFileSync(filePath)
  res.writeHead(200, securityHeaders(type))
  if (method === 'HEAD') res.end()
  else res.end(data)
}

function sendSpa(res, method) {
  const index = path.join(DIST_DIR, 'index.html')
  if (!fs.existsSync(index)) {
    res.writeHead(503, securityHeaders('text/plain; charset=utf-8'))
    res.end('Sales module UI is not built. Run npm run build:module')
    return
  }
  sendFile(res, index, method)
}

/**
 * Drop-in handler for the Operations homepage.
 *
 * After the homepage validates its own session cookie, call this for any
 * path under `/sales` (page, static assets, and `/sales/api/*`).
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{ session: object | null | undefined, pathname: string, method: string }} ctx
 * @returns {Promise<boolean>} true when the request was handled
 */
async function handleSalesRequest(req, res, ctx = {}) {
  const method = String(ctx.method || req.method || 'GET').toUpperCase()
  let pathname = String(ctx.pathname || '/')
  try {
    pathname = decodeURIComponent(pathname)
  } catch {
    /* keep raw */
  }

  // Normalize trailing slash for the page root only
  if (pathname === `${BASE}/`) pathname = BASE

  const underSales =
    pathname === BASE || pathname.startsWith(`${BASE}/`)
  if (!underSales) return false

  if (!ctx.session) {
    refuseUnauthed(req, res, { pathname, method })
    return true
  }

  try {
    await ensureMigrated()
  } catch (err) {
    console.error('sales-module migrate failed', err && err.message)
    if (pathname.startsWith(`${BASE}/api`)) {
      sendJson(res, 500, { error: 'Database unavailable' })
    } else {
      res.writeHead(500, securityHeaders('text/plain; charset=utf-8'))
      res.end('Database unavailable')
    }
    return true
  }

  if (pathname === `${BASE}/api` || pathname.startsWith(`${BASE}/api/`)) {
    if (!['GET', 'HEAD', 'PUT', 'POST', 'DELETE'].includes(method)) {
      sendJson(res, 405, { error: 'Method not allowed' })
      return true
    }
    if (method === 'HEAD') {
      // Treat HEAD like GET for API without body — simplest: 200 empty for known routes via GET path then drop body.
      // Instead return 204 for HEAD on API.
      res.writeHead(204, { 'Cache-Control': 'no-store' })
      res.end()
      return true
    }
    await handleApi(req, res, { pathname, method })
    return true
  }

  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, securityHeaders('text/plain; charset=utf-8'))
    res.end('Method not allowed')
    return true
  }

  // Static assets under /sales/...
  const rel = pathname === BASE ? 'index.html' : pathname.slice(BASE.length + 1)
  const candidate = safeJoin(DIST_DIR, rel)
  if (candidate && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    sendFile(res, candidate, method)
    return true
  }

  // SPA fallback for client routes under /sales
  sendSpa(res, method)
  return true
}

module.exports = {
  handleSalesRequest,
  ensureMigrated,
  DIST_DIR,
  BASE,
}
